import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { Project, RoadsGeoJson } from "@/lib/data/types";

interface FakeLayer {
  latLngs: unknown;
  options: Record<string, unknown>;
  setStyle: (style: Record<string, unknown>) => FakeLayer;
  bindTooltip: () => FakeLayer;
  getBounds: () => unknown;
  on: () => FakeLayer;
  bringToFront: ReturnType<typeof vi.fn>;
}

const leaflet = vi.hoisted(() => {
  const groupLayers = new Set<unknown>();
  const created: FakeLayer[] = [];

  return {
    groupLayers,
    created,
    fitBounds: vi.fn(),
    polyline: vi.fn((latLngs: unknown) => {
      const layer: FakeLayer = {
        latLngs,
        options: {},
        setStyle(style) {
          Object.assign(layer.options, style);
          return layer;
        },
        bindTooltip: () => layer,
        getBounds: () => latLngs,
        on: () => layer,
        bringToFront: vi.fn(),
      };
      created.push(layer);
      return layer;
    }),
  };
});

vi.mock("leaflet", () => {
  const group = {
    addTo: () => group,
    remove: () => group,
    clearLayers: () => leaflet.groupLayers.clear(),
    hasLayer: (layer: unknown) => leaflet.groupLayers.has(layer),
    addLayer: (layer: unknown) => leaflet.groupLayers.add(layer),
    removeLayer: (layer: unknown) => leaflet.groupLayers.delete(layer),
  };
  const noop = vi.fn();

  return {
    default: {
      layerGroup: () => group,
      polyline: leaflet.polyline,
      latLngBounds: () => {
        const extend = vi.fn();
        return { extend, isValid: () => extend.mock.calls.length > 0 };
      },
      DomEvent: {
        disableClickPropagation: noop,
        disableScrollPropagation: noop,
        off: noop,
        on: noop,
        stopPropagation: noop,
      },
    },
  };
});

vi.mock("react-leaflet", () => {
  const map = {
    fitBounds: leaflet.fitBounds, flyTo: vi.fn(), invalidateSize: vi.fn(), getContainer: () => document.body,
    on: vi.fn(), off: vi.fn(), getZoom: () => 11, getSize: () => ({ x: 900, y: 600 }),
    getBounds: () => ({ contains: () => true }), latLngToContainerPoint: () => ({ x: 450, y: 300 }),
  };
  return {
    MapContainer: ({ children }: { children: ReactNode }) => <div data-testid="map-container">{children}</div>,
    TileLayer: () => null,
    useMap: () => map,
  };
});

vi.mock("./NearMeRoadsControl", () => ({
  default: () => <div data-testid="near-me" />,
}));

import MumbaiMap, { type MumbaiMapProps } from "./MumbaiMap";

const ROADS_URL = "/data/roads.geojson?v=test";

const roads: RoadsGeoJson = {
  type: "FeatureCollection",
  features: [
    feature("f-active", "active-road"),
    feature("f-overdue", "overdue-road"),
    feature("f-unmatched", null),
  ],
};

const projectById = new Map<string, Project>([
  ["active-road", project("active-road", "2026-12-31")],
  ["overdue-road", project("overdue-road", "2026-06-01")],
]);

function feature(id: string, projectId: string | null): RoadsGeoJson["features"][number] {
  return {
    type: "Feature",
    properties: { id, projectId },
    geometry: { type: "MultiLineString", coordinates: [[[72.8, 19.0], [72.81, 19.01]]] },
  };
}

function project(id: string, endDate: string): Project {
  return {
    id,
    roadName: id,
    workCode: null,
    contractor: "M/s Builder",
    contractorRaw: "M/s Builder",
    ward: "A",
    zone: null,
    roadType: null,
    lengthM: 100,
    widthM: null,
    status: "In Progress",
    startDate: "2026-01-01",
    endDate,
    imagePath: null,
    hasGeometry: true,
    geometryIds: [],
  };
}

function mapProps(overrides: Partial<MumbaiMapProps> = {}): MumbaiMapProps {
  return {
    roadsUrl: ROADS_URL,
    projectById,
    visibleProjectIds: new Set(projectById.keys()),
    hasActiveFilters: false,
    ward: null,
    onSelectWard: vi.fn(),
    currentTodayIST: "2026-07-04",
    selectedProjectId: null,
    onProjectSelect: vi.fn(),
    ...overrides,
  };
}

function respondWith(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 503, json: () => Promise.resolve(body) } as Response);
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  leaflet.groupLayers.clear();
  leaflet.created.length = 0;
  leaflet.polyline.mockClear();
  leaflet.fitBounds.mockClear();
  globalThis.fetch = vi.fn(() => respondWith(roads)) as typeof fetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  vi.useRealTimers();
});

describe("MumbaiMap", () => {
  it("zooms on ward selection, excluding distant lines, without resetting the zoom on status changes", async () => {
    const projects = new Map(projectById);
    projects.set("overdue-road", { ...projects.get("overdue-road")!, distantGeometryIds: ["f-overdue"] });
    const props = mapProps({ projectById: projects });
    const { rerender } = render(<MumbaiMap {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Colaba, Ward A" }));
    expect(props.onSelectWard).toHaveBeenCalledWith("A");
    expect(leaflet.fitBounds).not.toHaveBeenCalled();
    rerender(<MumbaiMap {...props} ward="A" />);
    expect(leaflet.fitBounds).toHaveBeenCalledOnce();
    expect(leaflet.fitBounds.mock.calls[0][0].extend).toHaveBeenCalledExactlyOnceWith(leaflet.created[0].latLngs);
    expect(screen.queryByRole("button", { name: /Zoom to Ward/ })).not.toBeInTheDocument();
    rerender(<MumbaiMap {...props} ward="A" visibleProjectIds={new Set(["overdue-road"])} />);
    rerender(<MumbaiMap {...props} ward="T" />);
    expect(leaflet.fitBounds).toHaveBeenCalledOnce();
  });

  it("loads geometry from the versioned URL and draws one polyline per feature", async () => {
    render(<MumbaiMap {...mapProps()} />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading road geometry");
    expect(await screen.findByText("3 road segments shown")).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledWith(ROADS_URL, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(leaflet.polyline).toHaveBeenCalledTimes(3);
    expect(leaflet.created[0]?.latLngs).toEqual([[[19.0, 72.8], [19.01, 72.81]]]);
  });

  it("keeps unmatched segments but never draws a removed project as unmatched", async () => {
    const features = [feature("f-deleted", "removed-road"), feature("f-unmatched", null)];
    globalThis.fetch = vi.fn(() => respondWith({ ...roads, features })) as typeof fetch;
    render(<MumbaiMap {...mapProps()} />);

    expect(await screen.findByText("1 road segments shown")).toBeInTheDocument();
    expect(leaflet.created[0]?.options.weight).toBe(1.25);
  });

  it("restyles and hides layers in place when filters change, without rebuilding them", async () => {
    const { rerender } = render(<MumbaiMap {...mapProps()} />);
    await screen.findByText("3 road segments shown");
    const [activeLayer, overdueLayer, unmatchedLayer] = leaflet.created;
    expect(overdueLayer?.options.weight).toBe(6);
    const restyle = vi.spyOn(overdueLayer, "setStyle");
    const reattach = vi.spyOn(activeLayer, "setStyle");

    rerender(<MumbaiMap {...mapProps({ visibleProjectIds: new Set(["overdue-road"]), hasActiveFilters: true })} />);

    expect(await screen.findByText("1 road segments shown")).toBeInTheDocument();
    expect(leaflet.polyline).toHaveBeenCalledTimes(3);
    expect(restyle).not.toHaveBeenCalled();
    expect(leaflet.groupLayers.has(overdueLayer)).toBe(true);
    expect(leaflet.groupLayers.has(activeLayer)).toBe(false);
    expect(leaflet.groupLayers.has(unmatchedLayer)).toBe(false);

    rerender(<MumbaiMap {...mapProps()} />);
    expect(await screen.findByText("3 road segments shown")).toBeInTheDocument();
    expect(reattach).not.toHaveBeenCalled();
  });

  it("keeps a filtered-out selection drawn, highlighted, and on top", async () => {
    const { rerender } = render(<MumbaiMap {...mapProps()} />);
    await screen.findByText("3 road segments shown");
    const activeLayer = leaflet.created[0]!;

    rerender(
      <MumbaiMap
        {...mapProps({ visibleProjectIds: new Set(["overdue-road"]), hasActiveFilters: true, selectedProjectId: "active-road" })}
      />
    );

    expect(await screen.findByText("2 road segments shown")).toBeInTheDocument();
    expect(leaflet.groupLayers.has(activeLayer)).toBe(true);
    expect(activeLayer.options).toMatchObject({ weight: 7, opacity: 1 });
    expect(activeLayer.bringToFront).toHaveBeenCalled();
  });

  it("re-derives road styles when the IST date rolls over", async () => {
    const { rerender } = render(<MumbaiMap {...mapProps()} />);
    await screen.findByText("3 road segments shown");
    const activeLayer = leaflet.created[0]!;
    expect(activeLayer.options.weight).toBe(3.5);

    rerender(<MumbaiMap {...mapProps({ currentTodayIST: "2027-01-01" })} />);

    await waitFor(() => expect(activeLayer.options.weight).toBe(6));
    expect(leaflet.polyline).toHaveBeenCalledTimes(3);
  });

  it("shows a retryable error when geometry cannot be loaded, leaving the map usable", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    globalThis.fetch = vi.fn(() => respondWith({}, false)) as typeof fetch;
    render(<MumbaiMap {...mapProps()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Road geometry could not be loaded");
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);

    globalThis.fetch = vi.fn(() => respondWith(roads)) as typeof fetch;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("3 road segments shown")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("opens the disruption legend", () => {
    render(<MumbaiMap {...mapProps()} />);

    fireEvent.click(screen.getByRole("button", { name: /disruption status/i }));

    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });
});
