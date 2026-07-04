import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RoadsTableClient, { ROADS_PAGE_SIZE, type MonsoonRoad } from "./RoadsTableClient";

function makeRoad(index: number): MonsoonRoad {
  return {
    id: `road-${index}`,
    roadName: `Road ${index}`,
    workCode: `W-${index}`,
    contractor: "M/s Test Contractor",
    contractorRaw: "M/s Test Contractor",
    ward: "K/W",
    zone: "Western Suburbs",
    roadType: "Concrete",
    lengthM: 100 + index,
    widthM: 10,
    status: "In Progress",
    startDate: "2026-01-01",
    endDate: "2026-05-31",
    imagePath: null,
    hasGeometry: true,
    geometryIds: [`geometry-${index}`],
    overdueDays: index,
  };
}

describe("RoadsTableClient", () => {
  it("paginates roads and disables controls at the bounds", () => {
    const roads = Array.from({ length: ROADS_PAGE_SIZE + 2 }, (_, index) => makeRoad(index + 1));
    render(<RoadsTableClient roads={roads} />);

    expect(screen.getAllByRole("link", { name: /^Road / })).toHaveLength(ROADS_PAGE_SIZE);
    expect(screen.getByText(`Showing 1-${ROADS_PAGE_SIZE} of ${roads.length}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getAllByRole("link", { name: /^Road / })).toHaveLength(2);
    expect(screen.getByText(`Showing ${ROADS_PAGE_SIZE + 1}-${roads.length} of ${roads.length}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prev" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Prev" }));

    expect(screen.getAllByRole("link", { name: /^Road / })).toHaveLength(ROADS_PAGE_SIZE);
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("renders road names as dashboard deep links", () => {
    const roads = [makeRoad(1)];
    render(<RoadsTableClient roads={roads} />);

    expect(screen.getByRole("link", { name: "Road 1" })).toHaveAttribute("href", "/?road=road-1");
    expect(screen.getByRole("link", { name: "K/W" })).toHaveAttribute("href", "/ward/k-w");
  });

  it("preserves the empty state", () => {
    render(<RoadsTableClient roads={[]} />);

    const section = screen.getByRole("heading", { name: "Roads BMC lists In Progress" }).closest("section");
    expect(section).not.toBeNull();
    expect(within(section!).getByText("No roads match this monsoon deadline view.")).toBeInTheDocument();
  });
});
