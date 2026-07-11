import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { FilterState, RoadsGeoJson } from "@/lib/data/types";
import { loadRoadsGeoJson } from "@/lib/data/load";

const leafletMocks = vi.hoisted(() => ({
  disableClickPropagation: vi.fn(),
  disableScrollPropagation: vi.fn(),
  off: vi.fn(),
  on: vi.fn(),
  stopPropagation: vi.fn(),
}));

vi.mock("leaflet", () => ({
  default: {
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
  MapContainer: ({ children }: { children: ReactNode }) => <div data-testid="map-container">{children}</div>,
  TileLayer: () => null,
  GeoJSON: () => <div data-testid="geojson-layer" />,
  useMap: () => ({ fitBounds: vi.fn(), flyTo: vi.fn() }),
}));

vi.mock("./NearMeRoadsControl", () => ({
  default: () => <div data-testid="near-me" />,
}));

vi.mock("@/lib/data/load", async () => {
  const actual = await vi.importActual<typeof import("@/lib/data/load")>("@/lib/data/load");
  return { ...actual, loadRoadsGeoJson: vi.fn() };
});

import MumbaiMap from "./MumbaiMap";

const roadsData: RoadsGeoJson = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { id: "f1", projectId: null },
      geometry: { type: "MultiLineString", coordinates: [[[72.8, 19.0], [72.81, 19.01]]] },
    },
  ],
};

const filters: FilterState = { disruptions: [], ward: null, contractor: null, monsoonMissed: false };

function renderMap() {
  return render(
    <MumbaiMap
      onProjectSelect={vi.fn()}
      filters={filters}
      projects={[]}
      projectById={new Map()}
      currentTodayIST="2026-07-04"
      selectedProjectId={null}
      placeTarget={null}
      onPlaceTargetDismiss={vi.fn()}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MumbaiMap geometry retry", () => {
  it("shows a retry control on failure and renders after a successful retry", async () => {
    vi.mocked(loadRoadsGeoJson).mockRejectedValueOnce(new Error("geometry boom")).mockResolvedValue(roadsData);

    renderMap();

    expect(await screen.findByText("geometry boom")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/road segments shown/)).toBeInTheDocument();
    expect(screen.queryByText("geometry boom")).not.toBeInTheDocument();
  });

  it("retries geometry once when the browser goes back online", async () => {
    vi.mocked(loadRoadsGeoJson).mockRejectedValueOnce(new Error("geometry offline")).mockResolvedValue(roadsData);

    renderMap();

    expect(await screen.findByText("geometry offline")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(await screen.findByText(/road segments shown/)).toBeInTheDocument();
    expect(loadRoadsGeoJson).toHaveBeenCalledTimes(2);
  });
});
