import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { Project, RoadsGeoJson } from "@/lib/data/types";

const leafletMocks = vi.hoisted(() => ({
  disableClickPropagation: vi.fn(),
  disableScrollPropagation: vi.fn(),
  divIcon: vi.fn((options: unknown) => options),
  off: vi.fn(),
  on: vi.fn(),
  stopPropagation: vi.fn(),
}));

const reactLeafletMocks = vi.hoisted(() => {
  const map = {
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
  };

  return {
    ...map,
    map,
  };
});

vi.mock("leaflet", () => ({
  default: {
    divIcon: leafletMocks.divIcon,
    DomEvent: {
      disableClickPropagation: leafletMocks.disableClickPropagation,
      disableScrollPropagation: leafletMocks.disableScrollPropagation,
      off: leafletMocks.off,
      on: leafletMocks.on,
      stopPropagation: leafletMocks.stopPropagation,
    },
  },
}));

vi.mock("react-leaflet", () => ({
  Marker: ({ alt, title }: { alt?: string; title?: string }) => (
    <div aria-label={alt} data-testid="marker" title={title} />
  ),
  useMap: () => reactLeafletMocks.map,
}));

import NearMeRoadsControl, { getNearestRoadResults, isInsideGreaterMumbai } from "./NearMeRoadsControl";

const CURRENT_TODAY_IST = "2026-07-04";
const USER_LAT = 19;
const USER_LNG = 72.85;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("NearMeRoadsControl", () => {
  it("uses the shared point-results helper for a place-target point", () => {
    const roadsData = makeRoadsGeoJson([
      { id: "feature-k-west-1", projectId: "project-k-west-1" },
      { id: "feature-h-east", projectId: "project-h-east" },
    ]);
    const projectById = new Map([
      ["project-k-west-1", makeProject("project-k-west-1", "K/W")],
      ["project-h-east", makeProject("project-h-east", "H/E")],
    ]);

    const geolocationResults = getNearestRoadResults({
      point: [USER_LNG, USER_LAT],
      roadsData,
      projectById,
      currentTodayIST: CURRENT_TODAY_IST,
    });
    const placeResults = getNearestRoadResults({
      point: [USER_LNG, USER_LAT],
      roadsData,
      projectById,
      currentTodayIST: CURRENT_TODAY_IST,
    });

    expect(placeResults).toEqual(geolocationResults);
    expect(placeResults.nearbyRoads.map((road) => road.projectId)).toEqual([
      "project-k-west-1",
      "project-h-east",
    ]);
  });

  it("opens nearest roads for placeTarget with the place label", async () => {
    renderControl({
      roadsData: makeRoadsGeoJson([{ id: "feature-k-west-1", projectId: "project-k-west-1" }]),
      projectById: new Map([["project-k-west-1", makeProject("project-k-west-1", "K/W")]]),
      placeTarget: {
        lat: USER_LAT,
        lng: USER_LNG,
        label: "Bandra West",
      },
    });

    expect(await screen.findByRole("heading", { name: "Nearest road works" })).toBeInTheDocument();
    expect(screen.getByText("Bandra West")).toBeInTheDocument();
    expect(screen.getByLabelText("Bandra West")).toBeInTheDocument();
    expect(screen.getByText("project-k-west-1 Road")).toBeInTheDocument();
  });

  it("dismisses placeTarget results and clears the marker when the panel closes", async () => {
    const onPlaceTargetDismiss = vi.fn();
    renderControl({
      roadsData: makeRoadsGeoJson([{ id: "feature-k-west-1", projectId: "project-k-west-1" }]),
      projectById: new Map([["project-k-west-1", makeProject("project-k-west-1", "K/W")]]),
      placeTarget: {
        lat: USER_LAT,
        lng: USER_LNG,
        label: "Bandra West",
      },
      onPlaceTargetDismiss,
    });

    expect(await screen.findByLabelText("Bandra West")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close nearest roads" }));

    expect(onPlaceTargetDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Bandra West")).not.toBeInTheDocument();
  });

  it("renders the inferred ward line and link after location resolves", async () => {
    mockGeolocation();

    renderControl({
      roadsData: makeRoadsGeoJson([
        { id: "feature-k-west-1", projectId: "project-k-west-1" },
        { id: "feature-h-east", projectId: "project-h-east" },
        { id: "feature-k-west-2", projectId: "project-k-west-2" },
      ]),
      projectById: new Map([
        ["project-k-west-1", makeProject("project-k-west-1", "K/W")],
        ["project-h-east", makeProject("project-h-east", "H/E")],
        ["project-k-west-2", makeProject("project-k-west-2", "K/W")],
      ]),
    });

    fireEvent.click(screen.getByRole("button", { name: "Find road works near me" }));

    expect(await screen.findByRole("heading", { name: "Nearest road works" })).toBeInTheDocument();
    expect(screen.getByText(/You appear to be in/)).toBeInTheDocument();
    expect(screen.getByText("based on the nearest mapped roads")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ward K/W" })).toHaveAttribute("href", "/ward/k-w");
  });

  it("omits the inferred ward line when inference returns null", async () => {
    mockGeolocation();

    renderControl({
      roadsData: makeRoadsGeoJson([{ id: "feature-no-ward", projectId: "project-no-ward" }]),
      projectById: new Map([["project-no-ward", makeProject("project-no-ward", null)]]),
    });

    fireEvent.click(screen.getByRole("button", { name: "Find road works near me" }));

    expect(await screen.findByRole("heading", { name: "Nearest road works" })).toBeInTheDocument();
    expect(screen.queryByText(/You appear to be in/)).not.toBeInTheDocument();
    expect(screen.queryByText("based on the nearest mapped roads")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Ward / })).not.toBeInTheDocument();
  });
});

const roadsGeoJson = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "public/data/roads.geojson"), "utf8")
) as RoadsGeoJson;

describe("isInsideGreaterMumbai", () => {
  const insidePoints = [
    { name: "Colaba", lat: 18.906, lng: 72.815 },
    { name: "Bandra", lat: 19.06, lng: 72.83 },
    { name: "Andheri", lat: 19.119, lng: 72.847 },
    { name: "Borivali", lat: 19.23, lng: 72.85 },
    { name: "Mulund", lat: 19.17, lng: 72.95 },
  ];

  const outsidePoints = [
    { name: "Vashi", lat: 19.077, lng: 72.999 },
    { name: "Thane", lat: 19.218, lng: 72.978 },
    { name: "Panvel", lat: 18.99, lng: 73.11 },
  ];

  it.each(insidePoints)("treats $name as inside Greater Mumbai", ({ lat, lng }) => {
    expect(isInsideGreaterMumbai({ lat, lng })).toBe(true);
  });

  it.each(outsidePoints)("treats $name as outside Greater Mumbai", ({ lat, lng }) => {
    expect(isInsideGreaterMumbai({ lat, lng })).toBe(false);
  });

  it("contains every road coordinate in roads.geojson", () => {
    const outsideCoordinates: Array<[number, number]> = [];

    for (const feature of roadsGeoJson.features) {
      for (const line of feature.geometry.coordinates) {
        for (const [lng, lat] of line) {
          if (!isInsideGreaterMumbai({ lat, lng })) {
            outsideCoordinates.push([lng, lat]);
          }
        }
      }
    }

    expect(outsideCoordinates).toEqual([]);
  });
});

function renderControl({
  roadsData,
  projectById,
  placeTarget = null,
  onPlaceTargetDismiss = vi.fn(),
}: {
  roadsData: RoadsGeoJson;
  projectById: Map<string, Project>;
  placeTarget?: ComponentProps<typeof NearMeRoadsControl>["placeTarget"];
  onPlaceTargetDismiss?: () => void;
}) {
  return render(
    <NearMeRoadsControl
      roadsData={roadsData}
      projectById={projectById}
      currentTodayIST={CURRENT_TODAY_IST}
      onProjectSelect={vi.fn()}
      placeTarget={placeTarget}
      onPlaceTargetDismiss={onPlaceTargetDismiss}
    />
  );
}

function mockGeolocation() {
  const getCurrentPosition = vi.fn((success: PositionCallback) => {
    success({
      coords: {
        accuracy: 5,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        latitude: USER_LAT,
        longitude: USER_LNG,
        speed: null,
        toJSON: () => ({}),
      },
      timestamp: Date.now(),
      toJSON: () => ({}),
    });
  });

  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });

  return getCurrentPosition;
}

function makeRoadsGeoJson(features: { id: string; projectId: string }[]): RoadsGeoJson {
  return {
    type: "FeatureCollection",
    features: features.map((feature, index) => ({
      type: "Feature",
      properties: {
        id: feature.id,
        projectId: feature.projectId,
      },
      geometry: {
        type: "MultiLineString",
        coordinates: [
          [
            [USER_LNG + index * 0.0001, USER_LAT],
            [USER_LNG + index * 0.0001, USER_LAT + 0.001],
          ],
        ],
      },
    })),
  };
}

function makeProject(id: string, ward: string | null): Project {
  return {
    id,
    roadName: `${id} Road`,
    workCode: null,
    contractor: "M/s Test Contractor",
    contractorRaw: "M/s Test Contractor",
    ward,
    zone: null,
    roadType: "Concrete",
    lengthM: 100,
    widthM: 10,
    status: "In Progress",
    startDate: "2026-06-01",
    endDate: "2026-12-31",
    imagePath: null,
    hasGeometry: true,
    geometryIds: [id],
  };
}
