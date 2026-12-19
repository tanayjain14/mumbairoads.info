import { describe, expect, it } from "vitest";
import { mergeSnapshotIntoLedger } from "./ledger";
import type { DataSnapshot } from "./pipeline";
import type { Project } from "./types";
import { assertSafeReplacement, validateSnapshot } from "./validation";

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
  const features = projects.flatMap((project) => project.geometryIds.map((id) => ({
    type: "Feature" as const,
    properties: { id, projectId: project.id },
    geometry: { type: "MultiLineString" as const, coordinates: [[[72.85, 19.1], [72.86, 19.1]]] },
  })));
  const total = features.length;
  return {
    projects,
    roads: { type: "FeatureCollection", features },
    meta: {
      scrapedAt: "2026-07-11T02:00:00.000Z",
      sources: { projects: "fixture", roadLayer: "fixture" },
      counts: {
        projects: projects.length,
        features: total,
        matchedFeatures: total,
        unmatchedFeatures: 0,
        projectsWithGeometry: projects.filter((project) => project.hasGeometry).length,
        deletedProjects: projects.filter((project) => project.status === "Deleted").length,
      },
      validation: { joinMatchRate: total ? 1 : 0, ambiguousJoins: 0, notes: [] },
    },
    joinStats: { tier1: total, tier2: 0, ambiguous: 0, unmatched: 0, matched: total, duplicates: 0, total },
  };
}

const RELAXED = { minProjects: 1, minFeatures: 0, minJoinRate: 0 };

describe("publication against the last verified snapshot", () => {
  const prior = snapshotWith(Array.from({ length: 100 }, (_, i) => projectWith(`road-${i}`)));
  const { ledger } = mergeSnapshotIntoLedger(null, prior.projects, prior.meta.scrapedAt);

  it("rejects replays and mass removals hidden by new projects, then accepts the complete response", () => {
    const next = structuredClone(prior);
    expect(() => assertSafeReplacement(next, ledger, prior.meta)).toThrow(/repeated/);
    next.meta.scrapedAt = "2026-07-12T02:00:00.000Z";
    next.projects[0] = projectWith("new-1");
    next.projects[1] = projectWith("new-2");
    expect(() => assertSafeReplacement(next, ledger, prior.meta)).toThrow(/known projects/);
    next.projects[1] = prior.projects[1];
    expect(() => assertSafeReplacement(next, ledger, prior.meta)).not.toThrow();
  });

  it("rejects a dropped date column even when every road still matches", () => {
    const next = snapshotWith(prior.projects.map((project) => ({ ...project, endDate: null })));
    next.meta.scrapedAt = "2026-07-12T02:00:00.000Z";
    expect(() => assertSafeReplacement(next, ledger, prior.meta)).toThrow(/endDate/);
  });

  it("accepts an unchanged layer and completed work, but rejects lost progress or a rolled-back layer", () => {
    const before = structuredClone(ledger);
    for (const entry of before.entries) entry.state.pqcPercentProgress = 50;
    const meta = { ...prior.meta, roadLayerLastEditedAt: "2026-07-10T00:00:00.000Z" };
    const next = structuredClone(prior);
    next.meta.scrapedAt = "2026-07-12T02:00:00.000Z";
    next.meta.roadLayerLastEditedAt = meta.roadLayerLastEditedAt;
    expect(() => assertSafeReplacement(next, before, meta)).toThrow(/PQC progress/);
    for (const project of next.projects) project.status = "Completed";
    expect(() => assertSafeReplacement(next, before, meta)).not.toThrow();
    next.meta.roadLayerLastEditedAt = "2026-07-09T00:00:00.000Z";
    expect(() => assertSafeReplacement(next, before, meta)).toThrow(/went backwards/);
  });
});

describe("validateSnapshot project geometry coverage", () => {
  it("checks the actual links and counts even when the claimed match rate is perfect", () => {
    const snapshot = snapshotWith([projectWith("mapped", { hasGeometry: true, geometryIds: ["road-1"] })]);
    snapshot.roads.features[0].properties.projectId = "wrong";
    snapshot.roads.features[0].geometry.coordinates = [[]];
    snapshot.meta.counts.projects++;

    expect(validateSnapshot(snapshot, RELAXED)).toEqual(expect.arrayContaining([
      expect.stringContaining("does not match its project"),
      expect.stringContaining("fewer than two points"),
      expect.stringContaining("meta count for projects"),
    ]));
  });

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
