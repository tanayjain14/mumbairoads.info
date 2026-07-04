import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import SearchFilterBar from "../SearchFilterBar";
import type { FilterState } from "@/lib/data/types";

const defaultFilters: FilterState = {
  search: "",
  disruptions: [],
  ward: null,
  contractor: null,
};

const wards = ["A", "B", "K/W", "H/E"];
const contractors = ["M/s NCC Ltd", "M/s GHV Pvt Ltd"];

describe("SearchFilterBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders search input, disruption chips, ward dropdown, and contractor dropdown", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={vi.fn()}
      />
    );

    expect(screen.getByPlaceholderText("Search roads, contractors...")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Neglected")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();

    // Ward dropdown
    expect(screen.getByText("All Wards")).toBeInTheDocument();
    wards.forEach((w) => {
      expect(screen.getByRole("option", { name: w })).toBeInTheDocument();
    });

    // Contractor dropdown
    expect(screen.getByText("All Contractors")).toBeInTheDocument();
    contractors.forEach((c) => {
      expect(screen.getByRole("option", { name: c })).toBeInTheDocument();
    });
  });

  it("debounces search input and calls onFilterChange after 300ms", async () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
      />
    );

    const input = screen.getByPlaceholderText("Search roads, contractors...");
    fireEvent.change(input, { target: { value: "andheri" } });

    // Should not fire immediately
    expect(onChange).not.toHaveBeenCalled();

    // Advance timers by 300ms
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      search: "andheri",
    });
  });

  it("does not fire onFilterChange before debounce period", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
      />
    );

    const input = screen.getByPlaceholderText("Search roads, contractors...");
    fireEvent.change(input, { target: { value: "bandra" } });

    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("toggles disruption chip on click (adds to filter)", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Overdue"));
    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      disruptions: ["overdue"],
    });
  });

  it("toggles disruption chip off when already active", () => {
    const onChange = vi.fn();
    const filtersWithOverdue: FilterState = {
      ...defaultFilters,
      disruptions: ["overdue"],
    };
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={filtersWithOverdue}
        onFilterChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Overdue"));
    expect(onChange).toHaveBeenCalledWith({
      ...filtersWithOverdue,
      disruptions: [],
    });
  });

  it("changes ward dropdown and calls onFilterChange", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
      />
    );

    // Find the ward select (first combobox)
    const wardSelect = screen.getAllByRole("combobox")[0];
    fireEvent.change(wardSelect, { target: { value: "K/W" } });
    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      ward: "K/W",
    });
  });

  it("changes contractor dropdown and calls onFilterChange", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
      />
    );

    const contractorSelect = screen.getAllByRole("combobox")[1];
    fireEvent.change(contractorSelect, { target: { value: "M/s NCC Ltd" } });
    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      contractor: "M/s NCC Ltd",
    });
  });

  it("resets ward to null when All Wards selected", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={{ ...defaultFilters, ward: "A" }}
        onFilterChange={onChange}
      />
    );

    const wardSelect = screen.getAllByRole("combobox")[0];
    fireEvent.change(wardSelect, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      ward: null,
    });
  });

  it("shows clear filters button when filters are active", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={{ ...defaultFilters, ward: "A" }}
        onFilterChange={vi.fn()}
      />
    );

    expect(screen.getByText("Clear filters")).toBeInTheDocument();
  });

  it("hides clear filters button when no filters are active", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={vi.fn()}
      />
    );

    expect(screen.queryByText("Clear filters")).not.toBeInTheDocument();
  });

  it("resets all filters when clear button is clicked", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={{ search: "test", disruptions: ["overdue"], ward: "A", contractor: "M/s NCC Ltd" }}
        onFilterChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Clear filters"));
    expect(onChange).toHaveBeenCalledWith({
      search: "",
      disruptions: [],
      ward: null,
      contractor: null,
    });
  });

  it("applies active styling to selected disruption chips", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={{ ...defaultFilters, disruptions: ["overdue"] }}
        onFilterChange={vi.fn()}
      />
    );

    const overdueBtn = screen.getByText("Overdue");
    // Active chip should have color classes from DISRUPTION_CHIPS
    expect(overdueBtn.className).toContain("bg-accent-red/20");

    const neglectedBtn = screen.getByText("Neglected");
    // Inactive chip should have muted styling
    expect(neglectedBtn.className).toContain("text-text-muted");
  });
});
