import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDataSnapshot } from "../pipeline";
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

    expect(validateSnapshot(snapshot, { minProjects: 1, minFeatures: 1, minJoinRate: 0 })).toEqual([]);
    expect(snapshot.joinStats.tier2).toBe(1);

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
    expect(khernagar?.geometryIds).toHaveLength(2);
    expect(khernagar?.hasGeometry).toBe(true);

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
              }
            : {
                _id: `loc-${feature.properties.id}`,
                locationName: "",
                wardName: {
                  wardName: "D",
                  zoneName: "City",
                },
              },
        },
      };
    }),
  };
}

function toBmcDate(date: string | null | undefined): string | undefined {
  return date ? `${date}T00:00:00.000Z` : undefined;
}
