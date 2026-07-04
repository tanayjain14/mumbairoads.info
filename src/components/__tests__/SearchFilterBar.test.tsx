import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import SearchFilterBar from "../SearchFilterBar";
import type { FilterState } from "@/lib/data/types";

const defaultFilters: FilterState = {
  search: "",
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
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

    expect(screen.getByPlaceholderText("Search roads…")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Awaiting closeout")).toBeInTheDocument();
    expect(screen.getByText("Not Started")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Past monsoon deadline")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Monsoon report" })).toHaveAttribute("href", "/monsoon");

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

  it("renders a ward InfoTip", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={vi.fn()}
      />
    );

    const wardInfo = screen.getByRole("button", { name: "About Ward" });
    expect(wardInfo).toBeInTheDocument();

    fireEvent.focus(wardInfo);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Mumbai's municipal administration");
  });

  it("explains the missed monsoon methodology", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={vi.fn()}
      />
    );

    const monsoonInfo = screen.getByRole("button", { name: "About Past monsoon deadline" });
    fireEvent.focus(monsoonInfo);

    expect(screen.getByRole("tooltip")).toHaveTextContent("BMC still lists as In Progress");
    expect(screen.getByRole("tooltip")).toHaveTextContent("PQC completion date");
    expect(screen.getByRole("tooltip")).toHaveTextContent("completion photo");
    expect(screen.getByRole("tooltip")).toHaveTextContent("not counted");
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

    const input = screen.getByPlaceholderText("Search roads…");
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

    const input = screen.getByPlaceholderText("Search roads…");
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

  it("toggles the awaiting closeout chip on click", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Awaiting closeout"));
    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      disruptions: ["awaiting_closeout"],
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

  it("toggles missed monsoon chip and shows active data count", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={defaultFilters}
        onFilterChange={onChange}
        monsoonMissedCount={87}
      />
    );

    fireEvent.click(screen.getByText("Past monsoon deadline (87)"));
    expect(onChange).toHaveBeenCalledWith({
      ...defaultFilters,
      monsoonMissed: true,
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

    expect(screen.getByText("Clear")).toBeInTheDocument();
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

    expect(screen.queryByText("Clear")).not.toBeInTheDocument();
  });

  it("resets all filters when clear button is clicked", () => {
    const onChange = vi.fn();
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={{ search: "test", disruptions: ["overdue"], ward: "A", contractor: "M/s NCC Ltd", monsoonMissed: true }}
        onFilterChange={onChange}
      />
    );

    fireEvent.click(screen.getByText("Clear"));
    expect(onChange).toHaveBeenCalledWith({
      search: "",
      disruptions: [],
      ward: null,
      contractor: null,
      monsoonMissed: false,
    });
  });

  it("marks selected disruption and monsoon chips as pressed", () => {
    render(
      <SearchFilterBar
        wards={wards}
        contractors={contractors}
        filters={{ ...defaultFilters, disruptions: ["overdue"], monsoonMissed: true }}
        onFilterChange={vi.fn()}
      />
    );

    const overdueBtn = screen.getByText("Overdue");
    expect(overdueBtn).toHaveAttribute("aria-pressed", "true");

    const closeoutBtn = screen.getByText("Awaiting closeout");
    expect(closeoutBtn).toHaveAttribute("aria-pressed", "false");

    const neglectedBtn = screen.getByText("Not Started");
    expect(neglectedBtn).toHaveAttribute("aria-pressed", "false");

    const monsoonBtn = screen.getByText("Past monsoon deadline");
    expect(monsoonBtn).toHaveAttribute("aria-pressed", "true");
  });
});
