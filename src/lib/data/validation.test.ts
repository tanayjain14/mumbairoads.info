import { describe, expect, it } from "vitest";
import type { DataSnapshot } from "./pipeline";
import type { Project } from "./types";
import { validateSnapshot } from "./validation";

function projectWith(id: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    roadName: id,
    workCode: null,
    contractor: "M/s Coverage Builder",
    contractorRaw: "M/s Coverage Builder",
    ward: "A",
    zone: "City",
    roadType: "Mega CC Road",
    lengthM: 100,
    widthM: 10,
    status: "In Progress",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    imagePath: null,
    hasGeometry: false,
    geometryIds: [],
    ...overrides,
  };
}

function snapshotWith(projects: Project[]): DataSnapshot {
  return {
    projects,
    roads: { type: "FeatureCollection", features: [] },
    meta: {
      scrapedAt: "2026-07-11T02:00:00.000Z",
      sources: { projects: "fixture", roadLayer: "fixture" },
      counts: {
        projects: projects.length,
        features: 0,
        matchedFeatures: 0,
        unmatchedFeatures: 0,
        projectsWithGeometry: projects.filter((project) => project.hasGeometry).length,
        deletedProjects: projects.filter((project) => project.status === "Deleted").length,
      },
      validation: { joinMatchRate: 1, ambiguousJoins: 0, notes: [] },
    },
    joinStats: { tier1: 0, tier2: 0, ambiguous: 0, unmatched: 0, matched: 0, duplicates: 0, total: 0 },
  };
}

const RELAXED = { minProjects: 1, minFeatures: 0, minJoinRate: 0 };

describe("validateSnapshot project geometry coverage", () => {
  it("fails when non-deleted geometry coverage is below the floor", () => {
    const snapshot = snapshotWith([
      projectWith("mapped", { hasGeometry: true, geometryIds: ["road-1"] }),
      projectWith("unmapped"),
    ]);

    const errors = validateSnapshot(snapshot, RELAXED);

    expect(errors).toEqual([
      "Project geometry coverage 50.00% is below floor 80.00% (1/2 non-deleted projects)",
    ]);
  });

  it("excludes Deleted projects from the coverage denominator", () => {
    const snapshot = snapshotWith([
      projectWith("mapped", { hasGeometry: true, geometryIds: ["road-1"] }),
      projectWith("deleted-unmapped", { status: "Deleted" }),
    ]);

    expect(validateSnapshot(snapshot, RELAXED)).toEqual([]);
  });

  it("respects a configured coverage floor", () => {
    const snapshot = snapshotWith([
      projectWith("mapped", { hasGeometry: true, geometryIds: ["road-1"] }),
      projectWith("unmapped"),
    ]);

    expect(validateSnapshot(snapshot, { ...RELAXED, minProjectGeometryCoverage: 0.5 })).toEqual([]);
  });
});
