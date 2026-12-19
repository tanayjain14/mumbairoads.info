import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDataSnapshot, latestRoadLayerEdit } from "../pipeline";
import { validateSnapshot } from "../validation";
import type { Project, RoadFeature, RoadsGeoJson } from "../types";

const projectsFixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/data/fixtures/projects.fixture.json"), "utf8"),
) as Project[];
const roadsFixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/data/fixtures/roads.fixture.geojson"), "utf8"),
) as RoadsGeoJson;

const FIXTURE_SOURCES = {
  projects: "fixture://projects",
  roadLayer: "fixture://road-layer",
};

describe("data refresh pipeline", () => {
  it("joins fixture roads without using road name alone", () => {
    const snapshot = buildDataSnapshot(
      toRawProjectsPayload(projectsFixture),
      toRawRoadLayerPayload(projectsFixture, roadsFixture.features, {
        "road-e289-post-office-m-e": "2026-02-26",
      }),
      {
        scrapedAt: "2026-07-04T01:30:00.000Z",
        sources: FIXTURE_SOURCES,
      },
    );

    expect(validateSnapshot(snapshot, { minProjects: 1, minFeatures: 1, minJoinRate: 0, minProjectGeometryCoverage: 0 })).toEqual([]);
    // Post Office Road has different dates, Subhash Road has no start date in either feed.
    expect(snapshot.joinStats.tier2).toBe(2);

    const postOfficeProjectIds = snapshot.roads.features
      .map((feature) => feature.properties.projectId)
      .filter((projectId) => projectId?.startsWith("post-office-road"))
      .sort();
    expect(postOfficeProjectIds).toEqual([
      "post-office-road-m-e-2026-02-25",
      "post-office-road-r-c-2025-02-01",
    ]);

    const khernagar = snapshot.projects.find(
      (project) => project.id === "khernagar-road-no-04-h-e-2025-01-01",
    );
    // The fixture mirrors BMC sending this road twice with identical geometry; one copy is kept.
    expect(khernagar?.geometryIds).toHaveLength(1);
    expect(snapshot.joinStats.duplicates).toBe(1);
    expect(khernagar?.hasGeometry).toBe(true);

    const subhash = snapshot.projects.find(
      (project) => project.id === "subhash-road-bhandup-west-s-x",
    );
    expect(subhash?.timeline).toEqual(
      projectsFixture.find((project) => project.id === "subhash-road-bhandup-west-s-x")?.timeline,
    );

    const nccProjects = snapshot.projects.filter((project) => project.contractor === "M/s NCC Ltd");
    expect(nccProjects.map((project) => project.contractorRaw)).toEqual(
      expect.arrayContaining(["M/s NCC Ltd. W-421", "M/s N.C.C Ltd"]),
    );

    const unmatched = snapshot.roads.features.find((feature) => feature.properties.projectId === null);
    expect(unmatched).toBeDefined();

    for (const feature of snapshot.roads.features) {
      expect(Object.keys(feature.properties).sort()).toEqual(["id", "projectId"]);
    }
  });

  it("excludes malformed BMC dates from calculations and keeps the raw value", () => {
    const [base] = projectsFixture;
    const records = toRawProjectsPayload([base!]).data.map((record) => ({
      ...record,
      startDate: "0206-03-28T00:00:00.000Z",
      endDate: "2026-12-31T00:00:00.000Z",
    }));
    const snapshot = buildDataSnapshot({ data: records }, { type: "FeatureCollection", features: [] }, {
      scrapedAt: "2026-10-19T03:33:00.000Z",
      sources: FIXTURE_SOURCES,
    });

    const [project] = snapshot.projects;
    expect(project?.startDate).toBeNull();
    expect(project?.endDate).toBe("2026-12-31");
    expect(project?.malformedDates).toEqual({ startDate: "0206-03-28" });
    expect(snapshot.meta.validation.notes.some((note) => note.includes("0206-03-28"))).toBe(true);
  });

  it("keeps refreshing when two BMC records derive the same id", () => {
    const [base] = projectsFixture;
    const records = toRawProjectsPayload([base!, base!]).data.map((record, index) => ({
      ...record,
      startDate: undefined,
      endDate: index === 0 ? "2024-05-31T00:00:00.000Z" : "2025-05-31T00:00:00.000Z",
    }));
    const snapshot = buildDataSnapshot({ data: records }, { type: "FeatureCollection", features: [] }, {
      scrapedAt: "2026-10-19T03:33:00.000Z",
      sources: FIXTURE_SOURCES,
    });

    const ids = snapshot.projects.map((project) => project.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => id.endsWith("-2024-05-31") || id.endsWith("-2025-05-31"))).toBe(true);
  });

  it("drops BMC features that repeat identical geometry for the same project", () => {
    const khernagar = projectsFixture.find((project) => project.id === "khernagar-road-no-04-h-e-2025-01-01")!;
    const postOffice = projectsFixture.find((project) => project.id === "post-office-road-m-e-2026-02-25")!;
    const geometry: RoadFeature["geometry"] = {
      type: "MultiLineString",
      coordinates: [[[72.844, 19.06035], [72.84548, 19.06003]]],
    };
    const roadFeature = (id: string, projectId: string): RoadFeature => ({
      type: "Feature",
      properties: { id, projectId },
      geometry,
    });

    const snapshot = buildDataSnapshot(
      toRawProjectsPayload(projectsFixture),
      toRawRoadLayerPayload(projectsFixture, [
        roadFeature("dup-a", khernagar.id),
        roadFeature("dup-b", khernagar.id),
        roadFeature("dup-c", khernagar.id),
        roadFeature("same-shape-other-project", postOffice.id),
      ]),
      { scrapedAt: "2026-07-04T01:30:00.000Z", sources: FIXTURE_SOURCES },
    );

    expect(snapshot.joinStats).toMatchObject({ total: 4, duplicates: 2, matched: 2 });
    expect(snapshot.roads.features.map((feature) => feature.properties.projectId).sort()).toEqual(
      [khernagar.id, postOffice.id].sort(),
    );
    expect(snapshot.projects.find((project) => project.id === khernagar.id)?.geometryIds).toHaveLength(1);
    expect(snapshot.meta.counts.matchedFeatures + snapshot.meta.counts.unmatchedFeatures).toBe(
      snapshot.meta.counts.features,
    );
    expect(snapshot.meta.validation.notes).toContain(
      "Dropped 2 of 4 BMC road features that repeat identical geometry for the same project.",
    );
  });

  it("keeps distinct stretches but not reverse duplicates, repeated vertices or points", () => {
    const [project] = projectsFixture;
    const a = [72.83, 19], b = [72.84, 19], c = [72.85, 19];
    const features = [[[a, a, b]], [[b, a], [b, c]], [[c, b]], [[a, a]]].map((coordinates, i): RoadFeature => ({
      type: "Feature", properties: { id: String(i), projectId: project.id },
      geometry: { type: "MultiLineString", coordinates },
    }));
    const snapshot = buildDataSnapshot(toRawProjectsPayload([project]), toRawRoadLayerPayload([project], features));
    const lines = snapshot.roads.features.flatMap(f => f.geometry.coordinates);
    expect(lines.map(line => [...line].sort()).sort()).toEqual([[a, b], [b, c]]);
    expect(snapshot.projects[0].geometryIds).toEqual(snapshot.roads.features.map(f => f.properties.id));
    expect(snapshot.meta.counts.matchedFeatures).toBe(snapshot.roads.features.length);
    expect(snapshot.joinStats).toMatchObject({ total: 4, duplicates: 1, collapsed: 1 });
    expect(validateSnapshot(snapshot, { minProjects: 1, minFeatures: 2 })).toEqual([]);
    snapshot.joinStats.total++;
    expect(validateSnapshot(snapshot, { minProjects: 1, minFeatures: 2 })).toContain("Join statistics do not match road features");
  });

  it("rejects a missing line rather than treating it as a rounding collapse", () => {
    const [project] = projectsFixture;
    const feature: RoadFeature = {
      type: "Feature", properties: { id: "empty", projectId: project.id },
      geometry: { type: "MultiLineString", coordinates: [[]] },
    };
    expect(() => buildDataSnapshot(toRawProjectsPayload([project]), toRawRoadLayerPayload([project], [feature])))
      .toThrow(/fewer than two points/);
  });

  it("preserves BMC progress and provenance even when the only trace collapses after rounding", () => {
    const project = projectsFixture.find(p => p.timeline)!;
    const feature: RoadFeature = {
      type: "Feature", properties: { id: "dot", projectId: project.id },
      geometry: { type: "MultiLineString", coordinates: [[[72.83, 19], [72.830001, 19]]] },
    };
    const snapshot = buildDataSnapshot(toRawProjectsPayload([project]), toRawRoadLayerPayload([project], [feature]));
    expect(snapshot.projects[0]).toMatchObject({ hasGeometry: false, geometryIds: [], timeline: project.timeline });
    expect(snapshot.roads.features).toHaveLength(0);
    expect(snapshot.meta.validation.notes.join(" ")).toContain("no drawable");
  });

  it("does not treat two missing dates as proof of identity among namesakes", () => {
    const [project] = projectsFixture;
    const undated = { ...project, startDate: null };
    const layer = toRawRoadLayerPayload([undated], [roadsFixture.features[0]]);
    const snapshot = buildDataSnapshot(toRawProjectsPayload([project, undated]), layer);
    expect(snapshot.roads.features[0].properties.projectId).toBeNull();
    expect(snapshot.joinStats.ambiguous).toBe(1);
  });

  it.each(["2025-01-01", "2025-03-14"])("does not attach a stale shape and its progress across conflicting work codes on %s", (date) => {
    const project = projectsFixture[0];
    const [feature] = roadsFixture.features;
    const layer = toRawRoadLayerPayload([project], [feature], { [feature.properties.id]: date }, {
      [feature.properties.id]: { workCode: "W-999", pqcPercentProgress: 100 },
    });
    const snapshot = buildDataSnapshot(toRawProjectsPayload([{ ...project, status: "In Progress" }]), layer);
    expect(snapshot.roads.features[0].properties.projectId).toBeNull();
    expect(snapshot.projects[0].timeline).toBeUndefined();
  });

  it("keeps but warns on disconnected and implausibly short traces, regardless of drawing order", () => {
    const [project] = projectsFixture;
    const [feature] = roadsFixture.features;
    const a = [[72.83, 19], [72.831, 19]];
    const b = [[72.9, 19], [72.902, 19]];
    function mapped(coordinates: number[][][]) {
      const layer = toRawRoadLayerPayload([project], [{ ...feature, geometry: { ...feature.geometry, coordinates } }]);
      return buildDataSnapshot(toRawProjectsPayload([project]), layer).projects[0];
    }
    expect(mapped([a, b])).toMatchObject({ hasGeometry: true, geometryWarning: "separated" });
    expect(mapped([b, a]).geometryWarning).toBe("separated");
    expect(mapped([a]).geometryWarning).toBe("length");
    expect(mapped([b]).geometryWarning).toBeUndefined();
  });

  it("flags only the distant feature, even without a listed length, and keeps the whole project", () => {
    const project = { ...projectsFixture[0], ward: "F/N", lengthM: null };
    const makeFeature = (id: string, line: number[][]): RoadFeature => ({
      type: "Feature", properties: { id, projectId: project.id },
      geometry: { type: "MultiLineString", coordinates: [line] },
    });
    const distant = makeFeature("west", [[72.83638, 19.07845], [72.83698, 19.08134]]);
    const local = makeFeature("local", [[72.85572, 19.01525], [72.85806, 19.01723]]);
    const crossing = makeFeature("across", [[72.856, 18.99], [72.856, 19.07]]);
    const nearBoundary = makeFeature("edge", [[72.856, 19.055], [72.857, 19.055]]);
    const features = [local, distant, crossing, nearBoundary];
    const snapshot = buildDataSnapshot(toRawProjectsPayload([project]), toRawRoadLayerPayload([project], features));
    const [road] = snapshot.projects;
    const west = snapshot.roads.features.find(f => f.geometry.coordinates[0][0][0] === 72.83638)!;
    expect(road.geometryIds).toHaveLength(4);
    expect(road.distantGeometryIds).toEqual([west.properties.id]);
    expect(road.ward).toBe("F/N");
    expect(road.hasGeometry).toBe(true);
  });

  it("refuses blank coordinates rather than placing a road at zero longitude", () => {
    const [feature] = roadsFixture.features;
    const layer = toRawRoadLayerPayload([], [{ ...feature, geometry: {
      type: "MultiLineString", coordinates: [[[72.8, 19], [72.81, 19]]],
    } }]);
    const geometry = layer.features[0].geometry as { coordinates: unknown[][][] };
    geometry.coordinates[0][0][0] = " ";
    expect(() => buildDataSnapshot([], layer)).toThrow(/not numeric/);
  });

  it("does not pool unrelated unjoined locations just because they share a shape", () => {
    const [feature] = roadsFixture.features;
    const layer = toRawRoadLayerPayload([], [feature, { ...feature, properties: { id: "other", projectId: null } }]);
    expect(buildDataSnapshot([], layer).joinStats.unmatched).toBe(2);
  });

  it("refuses ambiguous tier-2 matches", () => {
    const duplicatePostOffice: Project = {
      ...projectsFixture.find((project) => project.id === "post-office-road-m-e-2026-02-25")!,
      id: "post-office-road-m-e-2026-03-01",
      startDate: "2026-03-01",
    };
    const projects = [...projectsFixture, duplicatePostOffice];
    const feature = roadsFixture.features.find(
      (roadFeature) => roadFeature.properties.projectId === "post-office-road-m-e-2026-02-25",
    )!;

    const snapshot = buildDataSnapshot(
      toRawProjectsPayload(projects),
      toRawRoadLayerPayload(projects, [feature], {
        [feature.properties.id]: "2026-02-26",
      }),
      {
        scrapedAt: "2026-07-04T01:30:00.000Z",
        sources: FIXTURE_SOURCES,
      },
    );

    expect(snapshot.joinStats.ambiguous).toBe(1);
    expect(snapshot.joinStats.matched).toBe(0);
    expect(snapshot.roads.features[0]?.properties.projectId).toBeNull();
  });

  it("parses phase timelines defensively for in-progress matches", () => {
    const subhashFeature = roadsFixture.features.find(
      (roadFeature) => roadFeature.properties.projectId === "subhash-road-bhandup-west-s-x",
    )!;

    const snapshot = buildDataSnapshot(
      toRawProjectsPayload(projectsFixture),
      toRawRoadLayerPayload(projectsFixture, [subhashFeature], {}, {
        [subhashFeature.properties.id]: {
          excavationPlannedStartDate: "not a date",
          excavationPlannedEndDate: "2025-12-13T00:00:00.000Z",
          layingOfDuctPlannedStartDate: "2024-11-21",
          layingOfDuctPlannedEndDate: "bad date",
          pqcPlannedStartDate: null,
          pqcPlannedEndDate: "",
          pqcPercentProgress: "101.52",
          completionDateOfPQC: "2026-02-01T00:00:00.000Z",
        },
      }),
      {
        scrapedAt: "2026-07-04T01:30:00.000Z",
        sources: FIXTURE_SOURCES,
      },
    );

    const subhash = snapshot.projects.find(
      (project) => project.id === "subhash-road-bhandup-west-s-x",
    );
    expect(subhash?.timeline).toEqual({
      excavation: {
        plannedStart: null,
        plannedEnd: "2025-12-13",
      },
      ducting: {
        plannedStart: "2024-11-21",
        plannedEnd: null,
      },
      concreting: {
        plannedStart: null,
        plannedEnd: null,
      },
      pqcPercentProgress: null,
      pqcCompletedOn: "2026-02-01",
    });
  });

  it("omits empty timelines and never attaches them to completed projects", () => {
    const subhashFeature = roadsFixture.features.find(
      (roadFeature) => roadFeature.properties.projectId === "subhash-road-bhandup-west-s-x",
    )!;
    const completedFeature = roadsFixture.features.find(
      (roadFeature) => roadFeature.properties.projectId === "post-office-road-m-e-2026-02-25",
    )!;

    const emptySnapshot = buildDataSnapshot(
      toRawProjectsPayload(projectsFixture),
      toRawRoadLayerPayload(projectsFixture, [subhashFeature], {}, {
        [subhashFeature.properties.id]: {
          excavationPlannedStartDate: "",
          excavationPlannedEndDate: "bad date",
          layingOfDuctPlannedStartDate: null,
          layingOfDuctPlannedEndDate: undefined,
          pqcPlannedStartDate: "",
          pqcPlannedEndDate: "bad date",
          pqcPercentProgress: 112.5,
          completionDateOfPQC: "not a date",
        },
      }),
      {
        scrapedAt: "2026-07-04T01:30:00.000Z",
        sources: FIXTURE_SOURCES,
      },
    );
    const emptyTimelineProject = emptySnapshot.projects.find(
      (project) => project.id === "subhash-road-bhandup-west-s-x",
    );
    expect(emptyTimelineProject).not.toHaveProperty("timeline");

    const completedSnapshot = buildDataSnapshot(
      toRawProjectsPayload(projectsFixture),
      toRawRoadLayerPayload(projectsFixture, [completedFeature], {}, {
        [completedFeature.properties.id]: {
          excavationPlannedStartDate: "2025-01-01T00:00:00.000Z",
          excavationPlannedEndDate: "2025-01-31T00:00:00.000Z",
          layingOfDuctPlannedStartDate: "2025-02-01T00:00:00.000Z",
          layingOfDuctPlannedEndDate: "2025-02-28T00:00:00.000Z",
          pqcPlannedStartDate: "2025-03-01T00:00:00.000Z",
          pqcPlannedEndDate: "2025-03-31T00:00:00.000Z",
          pqcPercentProgress: 100,
          completionDateOfPQC: "2025-04-01T00:00:00.000Z",
        },
      }),
      {
        scrapedAt: "2026-07-04T01:30:00.000Z",
        sources: FIXTURE_SOURCES,
      },
    );
    const completedProject = completedSnapshot.projects.find(
      (project) => project.id === "post-office-road-m-e-2026-02-25",
    );
    expect(completedProject?.status).toBe("Completed");
    expect(completedProject).not.toHaveProperty("timeline");
  });
});

describe("latestRoadLayerEdit", () => {
  const scrapedAt = "2026-10-01T10:00:00.000Z";
  const feature = (properties: Record<string, unknown>) => ({ properties });

  it("returns the newest record, location, or PQC edit timestamp", () => {
    const features = [
      feature({ modifiedOn: "2026-05-01T00:00:00.000Z", location: { modifiedOn: "2026-06-10T17:04:19.449Z" } }),
      feature({ location: { pqcStatusmodifiedOn: "2026-05-30T10:26:16.847Z" } }),
    ];

    expect(latestRoadLayerEdit(features, scrapedAt)).toBe("2026-06-10T17:04:19.449Z");
  });

  it("ignores timestamps after the scrape and unparseable values", () => {
    const features = [
      feature({ modifiedOn: "2031-01-01T00:00:00.000Z", location: { modifiedOn: "not a date" } }),
      feature({ location: { modifiedOn: "2026-06-01T00:00:00.000Z", pqcStatusmodifiedOn: 12 } }),
    ];

    expect(latestRoadLayerEdit(features, scrapedAt)).toBe("2026-06-01T00:00:00.000Z");
  });

  it("returns null when BMC records carry no edit timestamps", () => {
    expect(latestRoadLayerEdit([feature({ location: {} }), {}], scrapedAt)).toBeNull();
  });
});

function toRawProjectsPayload(projects: Project[]): { data: Record<string, unknown>[] } {
  return {
    data: projects.map((project) => ({
      contractorName: project.contractorRaw,
      roadName: project.roadName,
      length: project.lengthM,
      width: project.widthM,
      status: project.status,
      ward: project.ward,
      source: "fixture",
      completedRaodImagePath: project.imagePath ?? "",
      startDate: toBmcDate(project.startDate),
      endDate: toBmcDate(project.endDate),
    })),
  };
}

function toRawRoadLayerPayload(
  projects: Project[],
  roadFeatures: RoadFeature[],
  startDateOverrides: Record<string, string> = {},
  locationOverrides: Record<string, Record<string, unknown>> = {},
): { type: "FeatureCollection"; features: Record<string, unknown>[] } {
  const projectsById = new Map(projects.map((project) => [project.id, project]));

  return {
    type: "FeatureCollection",
    features: roadFeatures.map((feature) => {
      const project = feature.properties.projectId
        ? projectsById.get(feature.properties.projectId)
        : null;

      return {
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          _id: `feature-${feature.properties.id}`,
          geometrytype: feature.geometry,
          location: project
            ? {
                _id: `loc-${project.id}`,
                workCode: project.workCode,
                locationName: project.roadName,
                wardName: {
                  wardName: project.ward,
                  zoneName: project.zone,
                },
                contractorName: project.contractorRaw,
                length: project.lengthM,
                width: project.widthM,
                status: project.status,
                roadType: project.roadType,
                startDate: toBmcDate(startDateOverrides[feature.properties.id] ?? project.startDate),
                endDate: toBmcDate(project.endDate),
                ...toRawTimelineFields(project.timeline),
                ...locationOverrides[feature.properties.id],
              }
            : {
                _id: `loc-${feature.properties.id}`,
                locationName: "",
                wardName: {
                  wardName: "D",
                  zoneName: "City",
                },
                ...locationOverrides[feature.properties.id],
              },
        },
      };
    }),
  };
}

function toRawTimelineFields(timeline: Project["timeline"]): Record<string, unknown> {
  if (!timeline) {
    return {};
  }

  return {
    excavationPlannedStartDate: toBmcDate(timeline.excavation.plannedStart),
    excavationPlannedEndDate: toBmcDate(timeline.excavation.plannedEnd),
    layingOfDuctPlannedStartDate: toBmcDate(timeline.ducting.plannedStart),
    layingOfDuctPlannedEndDate: toBmcDate(timeline.ducting.plannedEnd),
    pqcPlannedStartDate: toBmcDate(timeline.concreting.plannedStart),
    pqcPlannedEndDate: toBmcDate(timeline.concreting.plannedEnd),
    pqcPercentProgress: timeline.pqcPercentProgress,
    completionDateOfPQC: toBmcDate(timeline.pqcCompletedOn),
  };
}

function toBmcDate(date: string | null | undefined): string | undefined {
  return date ? `${date}T00:00:00.000Z` : undefined;
}
