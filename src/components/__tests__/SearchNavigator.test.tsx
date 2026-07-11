import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchNavigator from "../SearchNavigator";
import type { Project } from "@/lib/data/types";
import { geocodeMumbai, type PlaceResult } from "@/lib/search/geocode";

vi.mock("@/lib/search/geocode", async () => {
  const actual = await vi.importActual<typeof import("@/lib/search/geocode")>("@/lib/search/geocode");

  return {
    ...actual,
    geocodeMumbai: vi.fn(),
  };
});

const currentTodayIST = "2026-07-04";
const bandraPlace: PlaceResult = {
  name: "Bandra West",
  subtitle: "Bandra, Mumbai Suburban, Mumbai",
  lat: 19.05,
  lng: 72.83,
};

beforeEach(() => {
  vi.mocked(geocodeMumbai).mockResolvedValue([]);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("SearchNavigator", () => {
  it("renders road, contractor, and place groups from fixtures", async () => {
    vi.mocked(geocodeMumbai).mockResolvedValue([bandraPlace]);

    renderNavigator();
    fireEvent.change(screen.getByRole("combobox", { name: "Search roads, contractors, places" }), {
      target: { value: "bandra" },
    });

    expect(screen.getByText("Roads")).toBeInTheDocument();
    expect(screen.getByText("Bandra Road")).toBeInTheDocument();
    expect(screen.getByText("not on map")).toBeInTheDocument();
    expect(screen.getByText("Contractors")).toBeInTheDocument();
    expect(screen.getByText("Bandra Infra")).toBeInTheDocument();

    expect(await screen.findByText("Places")).toBeInTheDocument();
    expect(screen.getByText("Bandra West")).toBeInTheDocument();
    expect(screen.getByText("Bandra, Mumbai Suburban, Mumbai")).toBeInTheDocument();
    expect(screen.getByText("Places © OpenStreetMap contributors (Photon)")).toBeInTheDocument();
  });

  it("fires onSelectRoad when a road row is clicked", () => {
    const onSelectRoad = vi.fn();
    renderNavigator({ onSelectRoad });

    fireEvent.change(screen.getByRole("combobox", { name: "Search roads, contractors, places" }), {
      target: { value: "sv" },
    });
    fireEvent.click(screen.getByRole("option", { name: /S\.V\. Road/ }));

    expect(onSelectRoad).toHaveBeenCalledWith("sv-road");
  });

  it("fires onSelectContractor when a contractor row is clicked", () => {
    const onSelectContractor = vi.fn();
    renderNavigator({ onSelectContractor });

    fireEvent.change(screen.getByRole("combobox", { name: "Search roads, contractors, places" }), {
      target: { value: "nc" },
    });
    fireEvent.click(screen.getByRole("option", { name: "NCC Build Co" }));

    expect(onSelectContractor).toHaveBeenCalledWith("NCC Build Co");
  });

  it("selects the active option with keyboard navigation and Enter", () => {
    const onSelectRoad = vi.fn();
    renderNavigator({ onSelectRoad });
    const input = screen.getByRole("combobox", { name: "Search roads, contractors, places" });

    fireEvent.change(input, { target: { value: "sv" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onSelectRoad).toHaveBeenCalledWith("sv-road");
  });

  it("ignores keydowns while an IME composition is active", () => {
    const onSelectRoad = vi.fn();
    renderNavigator({ onSelectRoad });
    const input = screen.getByRole("combobox", { name: "Search roads, contractors, places" });

    fireEvent.change(input, { target: { value: "sv" } });

    // keyCode 229 is the IME "processing" sentinel: navigation must not move.
    fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 229 });
    expect(input).not.toHaveAttribute("aria-activedescendant");

    // isComposing on the native event guards the commit key too.
    const composingEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    Object.defineProperty(composingEnter, "isComposing", { value: true });
    fireEvent(input, composingEnter);
    expect(onSelectRoad).not.toHaveBeenCalled();

    // Once composition ends, the same keys navigate and select as normal.
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectRoad).toHaveBeenCalledWith("sv-road");
  });

  it("closes the dropdown on Escape", () => {
    renderNavigator();
    const input = screen.getByRole("combobox", { name: "Search roads, contractors, places" });

    fireEvent.change(input, { target: { value: "sv" } });
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("renders an empty state when nothing matches", () => {
    renderNavigator();

    fireEvent.change(screen.getByRole("combobox", { name: "Search roads, contractors, places" }), {
      target: { value: "zz" },
    });

    expect(screen.getByText(/No matching road, contractor, or place/)).toBeInTheDocument();
  });

  it("renders a Photon failure row without blocking local results", async () => {
    vi.mocked(geocodeMumbai).mockRejectedValue(new Error("network down"));
    renderNavigator();

    fireEvent.change(screen.getByRole("combobox", { name: "Search roads, contractors, places" }), {
      target: { value: "bandra" },
    });

    expect(screen.getByText("Bandra Road")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Place search unavailable")).toBeInTheDocument();
    }, { timeout: 1_000 });
  });
});

function renderNavigator({
  onSelectRoad = vi.fn(),
  onSelectContractor = vi.fn(),
  onSelectPlace = vi.fn(),
}: {
  onSelectRoad?: (projectId: string) => void;
  onSelectContractor?: (name: string) => void;
  onSelectPlace?: (place: PlaceResult) => void;
} = {}) {
  return render(
    <SearchNavigator
      projects={[
        projectWith("sv-road", "S.V. Road", { ward: "A", contractor: "SV Builder" }),
        projectWith("bandra-road", "Bandra Road", {
          ward: "H/W",
          contractor: "Bandra Roads Ltd",
          hasGeometry: false,
          geometryIds: [],
        }),
        projectWith("deleted-band", "Bandra Deleted Road", { status: "Deleted" }),
      ]}
      contractors={["Bandra Infra", "NCC Build Co", "SV Builder"]}
      currentTodayIST={currentTodayIST}
      onSelectRoad={onSelectRoad}
      onSelectContractor={onSelectContractor}
      onSelectPlace={onSelectPlace}
    />
  );
}

function projectWith(id: string, roadName: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    roadName,
    workCode: null,
    contractor: "M/s Test Contractor",
    contractorRaw: "M/s Test Contractor",
    ward: "A",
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
    ...overrides,
  };
}
