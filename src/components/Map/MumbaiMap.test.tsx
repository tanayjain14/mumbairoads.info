import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { FilterState, RoadsGeoJson } from "@/lib/data/types";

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
  GeoJSON: ({ data }: { data: RoadsGeoJson }) => (
    <div data-testid="geojson-layer" data-feature-count={data.features.length} />
  ),
  useMap: () => ({ fitBounds: vi.fn(), flyTo: vi.fn() }),
}));

vi.mock("./NearMeRoadsControl", () => ({
  default: () => <div data-testid="near-me" />,
}));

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
      roadsData={roadsData}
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

describe("MumbaiMap", () => {
  it("renders supplied geometry immediately without a second data loader", () => {
    renderMap();

    expect(screen.getByTestId("geojson-layer")).toHaveAttribute("data-feature-count", "1");
    expect(screen.getByText("1 road segments shown")).toBeInTheDocument();
  });

  it("opens the disruption legend", () => {
    renderMap();

    fireEvent.click(screen.getByRole("button", { name: /disruption status/i }));

    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });
});
