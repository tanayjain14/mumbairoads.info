import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Project, RoadsGeoJson } from "@/lib/data/types";

const leafletMocks = vi.hoisted(() => ({
  disableClickPropagation: vi.fn(),
  disableScrollPropagation: vi.fn(),
  divIcon: vi.fn((options: unknown) => options),
  off: vi.fn(),
  on: vi.fn(),
  stopPropagation: vi.fn(),
}));

const reactLeafletMocks = vi.hoisted(() => ({
  flyTo: vi.fn(),
}));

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
  useMap: () => ({
    flyTo: reactLeafletMocks.flyTo,
  }),
}));

import NearMeRoadsControl from "./NearMeRoadsControl";

const CURRENT_TODAY_IST = "2026-07-04";
const USER_LAT = 19;
const USER_LNG = 72.85;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("NearMeRoadsControl", () => {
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

    fireEvent.click(screen.getByRole("button", { name: "Find disrupted roads near me" }));

    expect(await screen.findByRole("heading", { name: "Nearest disrupted roads" })).toBeInTheDocument();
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

    fireEvent.click(screen.getByRole("button", { name: "Find disrupted roads near me" }));

    expect(await screen.findByRole("heading", { name: "Nearest disrupted roads" })).toBeInTheDocument();
    expect(screen.queryByText(/You appear to be in/)).not.toBeInTheDocument();
    expect(screen.queryByText("based on the nearest mapped roads")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Ward / })).not.toBeInTheDocument();
  });
});

function renderControl({
  roadsData,
  projectById,
}: {
  roadsData: RoadsGeoJson;
  projectById: Map<string, Project>;
}) {
  return render(
    <NearMeRoadsControl
      roadsData={roadsData}
      projectById={projectById}
      currentTodayIST={CURRENT_TODAY_IST}
      onProjectSelect={vi.fn()}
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
