import { describe, expect, it } from "vitest";
import { compare, type Snapshot } from "../accuracy/score";
import projectsFixture from "../../src/lib/data/fixtures/projects.fixture.json";
import metaFixture from "../../src/lib/data/fixtures/meta.fixture.json";

const points = [[72.83, 19], [72.84, 19]];
const streets = [{ id: "a", ways: [{ points }] }];
const baseline: Snapshot = {
  projects: [{ ...projectsFixture[0], id: "a", ward: "B", status: "Completed", geometryIds: ["f"] }],
  roads: { type: "FeatureCollection", features: [{
    type: "Feature", properties: { id: "f", projectId: "a" },
    geometry: { type: "MultiLineString", coordinates: [points] },
  }] },
  meta: metaFixture,
};

describe("paired street benchmark", () => {
  it("recognises a real gain without changing the cohort", () => {
    const earlier = structuredClone(baseline);
    earlier.roads.features = [];
    expect(compare(earlier, baseline, streets)).toMatchObject({
      total: { references: 1, gained: ["a"], before: { missing: 1 }, after: { aligned: 1 } }, regressions: [],
    });
  });

  it("does not award a street gain for correcting a false mapped flag", () => {
    const earlier = structuredClone(baseline);
    earlier.roads.features[0].geometry.coordinates = [[points[0], points[0]]];
    const corrected = structuredClone(earlier);
    corrected.roads.features = [];
    corrected.projects[0].geometryIds = [];
    corrected.projects[0].hasGeometry = false;
    expect(compare(earlier, corrected, streets)).toMatchObject({
      total: { references: 1, gained: [], before: { falseMapClaims: 1 }, after: { falseMapClaims: 0, missing: 1 } },
      regressions: [],
    });
    expect(compare(corrected, earlier, streets).regressions.length).toBeGreaterThan(0);
  });

  it("checks the entire trace including an off-street bend between correct endpoints", () => {
    const candidate = structuredClone(baseline);
    candidate.roads.features[0].geometry.coordinates[0].splice(1, 0, [72.835, 19.001]);
    const result = compare(baseline, candidate, streets);
    expect(result.total).toMatchObject({ references: 1, before: { aligned: 1 }, after: { disagree: 1 }, lost: ["a"] });
    expect(result.regressions).not.toEqual([]);
  });

  it.each(["exclude", "declare deleted", "relabel", "erase", "point", "truncate"])('rejects "%s" without changing strata', change => {
    const candidate = structuredClone(baseline);
    const p = candidate.projects[0];
    if (change === "exclude") { candidate.projects = []; candidate.roads.features = []; }
    if (change === "declare deleted") p.status = "Deleted";
    if (change === "relabel") { p.status = "On Hold"; p.ward = "A"; }
    if (change === "erase") candidate.roads.features = [];
    if (change === "point") candidate.roads.features[0].geometry.coordinates = [[points[0], points[0]]];
    if (change === "truncate") candidate.roads.features[0].geometry.coordinates = [[points[0], [72.831, 19]]];
    const result = compare(baseline, candidate, streets);
    expect(result.split.heldOut.references).toBe(1);
    expect(result.byStatus.Completed.references).toBe(1);
    expect(result.regressions.length).toBeGreaterThan(0);
  });

  it("refuses duplicates and comparisons across scrapes", () => {
    expect(() => compare(baseline, { ...baseline, projects: [...baseline.projects, ...baseline.projects] }, streets)).toThrow();
    expect(() => compare(baseline, { ...baseline, meta: { ...metaFixture, scrapedAt: "2026-12-15" } }, streets)).toThrow();
  });
});
