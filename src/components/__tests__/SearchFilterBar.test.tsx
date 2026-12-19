import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SearchFilterBar from "../SearchFilterBar";
import type { FilterState } from "@/lib/data/types";

const defaultFilters: FilterState = {
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
};

const wards = ["A", "B", "K/W", "H/E"];
const contractors = ["M/s NCC Ltd", "M/s GHV Pvt Ltd"];

function renderBar({
  filters = defaultFilters,
  onFilterChange = vi.fn(),
  monsoonMissedCount = 0,
}: {
  filters?: FilterState;
  onFilterChange?: (filters: FilterState) => void;
  monsoonMissedCount?: number;
} = {}) {
  return {
    onFilterChange,
    ...render(
      <SearchFilterBar
        projects={[]}
        wards={wards}
        contractors={contractors}
        filters={filters}
        onFilterChange={onFilterChange}
        currentTodayIST="2026-07-04"
        onSelectRoad={vi.fn()}
        onSelectContractor={vi.fn()}
        onSelectPlace={vi.fn()}
        monsoonMissedCount={monsoonMissedCount}
      />
    ),
  };
}

describe("SearchFilterBar", () => {
  it("renders the search navigator, disruption chips, ward dropdown, and contractor dropdown", () => {
    renderBar();

    expect(screen.getByPlaceholderText("Search roads, contractors, places…")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Awaiting closeout")).toBeInTheDocument();
    expect(screen.getByText("Not Started")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Past monsoon deadline")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Monsoon report" })).toHaveAttribute("href", "/monsoon");

    expect(screen.getByText("All Wards")).toBeInTheDocument();
    wards.forEach((ward) => {
      expect(screen.getByRole("option", { name: new RegExp(`^${ward} · `) })).toHaveValue(ward);
    });

    expect(screen.getByText("All Contractors")).toBeInTheDocument();
    contractors.forEach((contractor) => {
      expect(screen.getByRole("option", { name: contractor })).toBeInTheDocument();
    });
  });

  it("renders a ward InfoTip", () => {
    renderBar();

    const wardInfo = screen.getByRole("button", { name: "About Ward" });
    fireEvent.focus(wardInfo);

    expect(screen.getByRole("tooltip")).toHaveTextContent("Mumbai's municipal administration");
  });

  it("explains the missed monsoon methodology", () => {
    renderBar();

    const monsoonInfo = screen.getByRole("button", { name: "About Past monsoon deadline" });
    fireEvent.focus(monsoonInfo);

    expect(screen.getByRole("tooltip")).toHaveTextContent("BMC still lists as In Progress");
    expect(screen.getByRole("tooltip")).toHaveTextContent("PQC completion date backed by near-complete progress");
    expect(screen.getByRole("tooltip")).toHaveTextContent("A BMC progress photo alone does not exempt a road");
    expect(screen.getByRole("tooltip")).toHaveTextContent("not counted");
  });

  it("toggles disruption chip on click", () => {
    const onFilterChange = vi.fn();
    renderBar({ onFilterChange });

    fireEvent.click(screen.getByText("Overdue"));

    expect(onFilterChange).toHaveBeenCalledWith({
      ...defaultFilters,
      disruptions: ["overdue"],
    });
  });

  it("toggles the awaiting closeout chip on click", () => {
    const onFilterChange = vi.fn();
    renderBar({ onFilterChange });

    fireEvent.click(screen.getByText("Awaiting closeout"));

    expect(onFilterChange).toHaveBeenCalledWith({
      ...defaultFilters,
      disruptions: ["awaiting_closeout"],
    });
  });

  it("toggles disruption chip off when already active", () => {
    const onFilterChange = vi.fn();
    const filtersWithOverdue: FilterState = {
      ...defaultFilters,
      disruptions: ["overdue"],
    };
    renderBar({ filters: filtersWithOverdue, onFilterChange });

    fireEvent.click(screen.getByText("Overdue"));

    expect(onFilterChange).toHaveBeenCalledWith({
      ...filtersWithOverdue,
      disruptions: [],
    });
  });

  it("toggles missed monsoon chip and shows active data count", () => {
    const onFilterChange = vi.fn();
    renderBar({ onFilterChange, monsoonMissedCount: 87 });

    fireEvent.click(screen.getByText("Past monsoon deadline (87)"));

    expect(onFilterChange).toHaveBeenCalledWith({
      ...defaultFilters,
      monsoonMissed: true,
    });
  });

  it("changes ward dropdown and calls onFilterChange", () => {
    const onFilterChange = vi.fn();
    renderBar({ onFilterChange });

    fireEvent.change(screen.getByLabelText("Filter by ward"), { target: { value: "K/W" } });

    expect(onFilterChange).toHaveBeenCalledWith({
      ...defaultFilters,
      ward: "K/W",
    });
  });

  it("changes contractor dropdown and calls onFilterChange", () => {
    const onFilterChange = vi.fn();
    renderBar({ onFilterChange });

    fireEvent.change(screen.getByLabelText("Filter by contractor"), { target: { value: "M/s NCC Ltd" } });

    expect(onFilterChange).toHaveBeenCalledWith({
      ...defaultFilters,
      contractor: "M/s NCC Ltd",
    });
  });

  it("resets ward to null when All Wards selected", () => {
    const onFilterChange = vi.fn();
    renderBar({ filters: { ...defaultFilters, ward: "A" }, onFilterChange });

    fireEvent.change(screen.getByLabelText("Filter by ward"), { target: { value: "" } });

    expect(onFilterChange).toHaveBeenCalledWith({
      ...defaultFilters,
      ward: null,
    });
  });

  it("shows clear filters button when filters are active", () => {
    renderBar({ filters: { ...defaultFilters, ward: "A" } });

    expect(screen.getByText("Clear")).toBeInTheDocument();
  });

  it("hides clear filters button when no filters are active", () => {
    renderBar();

    expect(screen.queryByText("Clear")).not.toBeInTheDocument();
  });

  it("resets all filters when clear button is clicked", () => {
    const onFilterChange = vi.fn();
    renderBar({
      filters: { disruptions: ["overdue"], ward: "A", contractor: "M/s NCC Ltd", monsoonMissed: true },
      onFilterChange,
    });

    fireEvent.click(screen.getByText("Clear"));

    expect(onFilterChange).toHaveBeenCalledWith({
      disruptions: [],
      ward: null,
      contractor: null,
      monsoonMissed: false,
    });
  });

  it("marks selected disruption and monsoon chips as pressed", () => {
    renderBar({ filters: { ...defaultFilters, disruptions: ["overdue"], monsoonMissed: true } });

    expect(screen.getByText("Overdue")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Awaiting closeout")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Not Started")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Past monsoon deadline")).toHaveAttribute("aria-pressed", "true");
  });
});
