import { describe, expect, it } from "vitest";
import { isRoadFeatureVisible } from "./roadVisibility";

describe("isRoadFeatureVisible", () => {
  const visibleProjectIds = new Set(["visible-1"]);

  it("keeps the selected road visible even when filters exclude it", () => {
    expect(
      isRoadFeatureVisible({
        projectId: "selected-road",
        selectedProjectId: "selected-road",
        visibleProjectIds,
        hasActiveFilters: true,
      })
    ).toBe(true);
  });

  it("shows a matched road that passes the active filters", () => {
    expect(
      isRoadFeatureVisible({
        projectId: "visible-1",
        selectedProjectId: null,
        visibleProjectIds,
        hasActiveFilters: true,
      })
    ).toBe(true);
  });

  it("hides a non-selected road that the active filters exclude", () => {
    expect(
      isRoadFeatureVisible({
        projectId: "hidden-1",
        selectedProjectId: "selected-road",
        visibleProjectIds,
        hasActiveFilters: true,
      })
    ).toBe(false);
  });

  it("shows unmatched geometry only when no filters are active", () => {
    expect(
      isRoadFeatureVisible({
        projectId: null,
        selectedProjectId: null,
        visibleProjectIds,
        hasActiveFilters: false,
      })
    ).toBe(true);
    expect(
      isRoadFeatureVisible({
        projectId: null,
        selectedProjectId: null,
        visibleProjectIds,
        hasActiveFilters: true,
      })
    ).toBe(false);
  });
});
