import { describe, expect, it } from "vitest";
import { applyFilters } from "./filter";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import type { FilterState, Project } from "./types";

const projectsFixture = projectsFixtureJson as Project[];
const defaultFilters: FilterState = {
  search: "",
  disruptions: [],
  ward: null,
  contractor: null,
};

describe("applyFilters", () => {
  it("excludes Deleted projects by default while preserving them in source data", () => {
    expect(projectsFixture.some((project) => project.status === "Deleted")).toBe(true);

    const filtered = applyFilters(projectsFixture, defaultFilters, "2026-07-04");

    expect(filtered).toHaveLength(projectsFixture.length - 1);
    expect(filtered.every((project) => project.status !== "Deleted")).toBe(true);
  });

  it("searches road name and canonical contractor with case-insensitive substring semantics", () => {
    const roadMatches = applyFilters(projectsFixture, { ...defaultFilters, search: "POST office" }, "2026-07-04");
    const contractorMatches = applyFilters(projectsFixture, { ...defaultFilters, search: "ncc" }, "2026-07-04");

    expect(roadMatches.map((project) => project.id).sort()).toEqual([
      "post-office-road-m-e-2026-02-25",
      "post-office-road-r-c-2025-02-01",
    ]);
    expect(contractorMatches.map((project) => project.id).sort()).toEqual([
      "1st-pasta-lane-a-2024-12-01",
      "khernagar-road-no-04-h-e-2025-01-01",
    ]);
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
});
