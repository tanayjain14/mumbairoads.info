import { describe, expect, it } from "vitest";
import { applyFilters, isFilterActive, toggleDisruption } from "./filter";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import type { FilterState, Project } from "./types";

const projectsFixture = projectsFixtureJson as Project[];
const defaultFilters: FilterState = {
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
};

describe("applyFilters", () => {
  it("treats missed monsoon as an active filter", () => {
    expect(isFilterActive(defaultFilters)).toBe(false);
    expect(isFilterActive({ ...defaultFilters, monsoonMissed: true })).toBe(true);
  });

  it("excludes Deleted projects by default while preserving them in source data", () => {
    expect(projectsFixture.some((project) => project.status === "Deleted")).toBe(true);

    const filtered = applyFilters(projectsFixture, defaultFilters, "2026-07-04");

    expect(filtered).toHaveLength(projectsFixture.length - 1);
    expect(filtered.every((project) => project.status !== "Deleted")).toBe(true);
  });

  it("filters by exact ward", () => {
    const filtered = applyFilters(projectsFixture, { ...defaultFilters, ward: "A" }, "2026-07-04");

    expect(filtered.map((project) => project.id).sort()).toEqual([
      "1st-pasta-lane-a-2024-12-01",
      "nanabhai-moose-marg-a-2025-11-01",
    ]);
  });

  it("filters by exact canonical contractor without splitting same-contractor work codes", () => {
    const filtered = applyFilters(
      projectsFixture,
      { ...defaultFilters, contractor: "M/s NCC Ltd" },
      "2026-07-04"
    );

    expect(filtered.map((project) => project.workCode).sort()).toEqual(["C-322", "W-421"]);
    expect(new Set(filtered.map((project) => project.contractor))).toEqual(new Set(["M/s NCC Ltd"]));
  });

  it("applies multi-disruption filters using derived status", () => {
    const filtered = applyFilters(
      projectsFixture,
      { ...defaultFilters, disruptions: ["completed", "neglected"] },
      "2026-07-04"
    );

    expect(filtered).toHaveLength(7);
    expect(filtered.some((project) => project.status === "Not Started")).toBe(true);
    expect(filtered.every((project) => project.status === "Completed" || project.status === "Not Started")).toBe(true);
  });

  it("filters missed monsoon projects as an additional AND condition", () => {
    const missedProject = {
      ...projectsFixture[0],
      id: "missed-monsoon",
      roadName: "May End Road",
      contractor: "M/s Monsoon Contractor",
      ward: "A",
      status: "In Progress",
      endDate: "2026-05-31",
      imagePath: null,
      timeline: undefined,
    } satisfies Project;
    const lateButNotMonsoon = {
      ...projectsFixture[0],
      id: "late-after-monsoon",
      roadName: "June End Road",
      contractor: "M/s Monsoon Contractor",
      ward: "A",
      status: "In Progress",
      endDate: "2026-06-01",
      imagePath: null,
      timeline: undefined,
    } satisfies Project;
    const differentWardMissed = {
      ...projectsFixture[0],
      id: "different-ward-missed",
      roadName: "Other Ward Road",
      contractor: "M/s Other Contractor",
      ward: "B",
      status: "In Progress",
      endDate: "2026-05-31",
      imagePath: null,
      timeline: undefined,
    } satisfies Project;

    const filtered = applyFilters(
      [missedProject, lateButNotMonsoon, differentWardMissed],
      { ...defaultFilters, ward: "A", monsoonMissed: true },
      "2026-06-01"
    );

    expect(filtered.map((project) => project.id)).toEqual(["missed-monsoon"]);
  });

  it("does not include awaiting-closeout roads in the missed monsoon filter", () => {
    const awaitingCloseout = {
      ...projectsFixture[0],
      id: "closeout-monsoon",
      roadName: "Closeout Monsoon Road",
      contractor: "M/s Monsoon Contractor",
      status: "In Progress",
      endDate: "2026-05-31",
      imagePath: null,
      timeline: {
        excavation: { plannedStart: null, plannedEnd: null },
        ducting: { plannedStart: null, plannedEnd: null },
        concreting: { plannedStart: null, plannedEnd: null },
        pqcPercentProgress: 100,
        pqcCompletedOn: null,
      },
    } satisfies Project;
    const missed = {
      ...awaitingCloseout,
      id: "missed-monsoon",
      roadName: "Missed Monsoon Road",
      timeline: {
        ...awaitingCloseout.timeline,
        pqcPercentProgress: 99.9,
      },
    } satisfies Project;

    const filtered = applyFilters(
      [awaitingCloseout, missed],
      { ...defaultFilters, monsoonMissed: true },
      "2026-06-01"
    );

    expect(filtered.map((project) => project.id)).toEqual(["missed-monsoon"]);
  });

  it("includes photo-only roads in the missed monsoon filter", () => {
    const photoOnlyCloseout = {
      ...projectsFixture[0],
      id: "photo-only-closeout-monsoon",
      roadName: "Photo-only Closeout Monsoon Road",
      contractor: "M/s Monsoon Contractor",
      status: "In Progress",
      endDate: "2026-05-31",
      imagePath: "LocationCompletedRoads/photo-only-closeout.jpg",
      timeline: {
        excavation: { plannedStart: null, plannedEnd: null },
        ducting: { plannedStart: null, plannedEnd: null },
        concreting: { plannedStart: null, plannedEnd: null },
        pqcPercentProgress: 75,
        pqcCompletedOn: null,
      },
    } satisfies Project;
    const missed = {
      ...photoOnlyCloseout,
      id: "missed-monsoon",
      roadName: "Missed Monsoon Road",
      imagePath: null,
    } satisfies Project;

    const filtered = applyFilters(
      [photoOnlyCloseout, missed],
      { ...defaultFilters, monsoonMissed: true },
      "2026-06-01"
    );

    expect(filtered.map((project) => project.id)).toEqual(["photo-only-closeout-monsoon", "missed-monsoon"]);
  });
});

describe("toggleDisruption", () => {
  const base: FilterState = { disruptions: ["overdue"], ward: "A", contractor: null, monsoonMissed: true };

  it("adds a missing status and removes a present one, keeping the other filters", () => {
    expect(toggleDisruption(base, "active")).toEqual({ ...base, disruptions: ["overdue", "active"] });
    expect(toggleDisruption(base, "overdue")).toEqual({ ...base, disruptions: [] });
  });

  it("does not mutate the input filters", () => {
    toggleDisruption(base, "active");
    expect(base.disruptions).toEqual(["overdue"]);
  });
});
