import type {
  Meta,
  Project,
  ProjectTimeline,
  RoadFeature,
  RoadFeatureGeometry,
  RoadsGeoJson,
} from "./types";
import {
  canonicalizeContractor,
  canonicalizeWard,
  canonicalizeZone,
  isBmcStatus,
  isRecord,
  nonEmptyString,
  normalizeBmcStatus,
  normalizeNameForJoin,
  normalizeWorkCode,
  projectSlugId,
  roundCoordinate,
  slugPart,
  stableHash,
  toBmcDate,
  toFiniteNumber,
  toPercentProgress,
} from "./normalization";

export const PROJECTS_SOURCE_URL = "https://roads.mcgm.gov.in:3000/api/publicdashboard";
export const ROAD_LAYER_SOURCE_URL =
  "https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer";

export interface SnapshotSources {
  projects: string;
  roadLayer: string;
}

export interface NormalizedLayerLocation {
  roadName: string;
  workCode: string | null;
  contractor: string;
  contractorRaw: string;
  ward: string | null;
  zone: string | null;
  roadType: string | null;
  lengthM: number | null;
  widthM: number | null;
  status: string | null;
  startDate: string | null;
  endDate: string | null;
  timeline: ProjectTimeline | null;
  locationId: string | null;
  sourceFeatureId: string | null;
}

export interface NormalizedLayerFeature {
  id: string;
  geometry: RoadFeatureGeometry;
  location: NormalizedLayerLocation;
}

export interface JoinStats {
  tier1: number;
  tier2: number;
  ambiguous: number;
  unmatched: number;
  matched: number;
  /** Source features dropped because BMC repeats identical geometry for the same project. */
  duplicates: number;
  /** Source features before duplicates were dropped. */
  total: number;
}

type JoinOutcome = "tier1" | "tier2" | "ambiguous" | "unmatched";

export interface DataSnapshot {
  projects: Project[];
  roads: RoadsGeoJson;
  meta: Meta;
  joinStats: JoinStats;
}

interface BuildSnapshotOptions {
  scrapedAt?: string;
  sources?: SnapshotSources;
}

export function buildDataSnapshot(
  projectsPayload: unknown,
  roadLayerPayload: unknown,
  options: BuildSnapshotOptions = {},
): DataSnapshot {
  const scrapedAt = options.scrapedAt ?? new Date().toISOString();
  const referenceYear = new Date(scrapedAt).getUTCFullYear();
  const rawLayerFeatures = extractRoadLayerFeatures(roadLayerPayload);
  const layerFeatures = normalizeRoadLayerFeatures(rawLayerFeatures, referenceYear);
  const wardZones = buildWardZoneMap(layerFeatures);
  const projects = normalizeProjects(extractProjectRecords(projectsPayload), wardZones, referenceYear);
  const joined = joinFeaturesToProjects(projects, layerFeatures);
  const meta = buildMeta(joined.projects, joined.roads, joined.stats, {
    scrapedAt,
    sources: options.sources ?? {
      projects: PROJECTS_SOURCE_URL,
      roadLayer: ROAD_LAYER_SOURCE_URL,
    },
  });
  meta.roadLayerLastEditedAt = latestRoadLayerEdit(rawLayerFeatures, scrapedAt);

  return {
    projects: joined.projects,
    roads: joined.roads,
    meta,
    joinStats: joined.stats,
  };
}

/**
 * The newest modifiedOn/pqcStatusmodifiedOn timestamp BMC recorded on any road-layer record, so
 * the site can say how current BMC's own progress data is, separately from when it was scraped.
 * Timestamps after the scrape (clock or data-entry errors) are ignored.
 */
export function latestRoadLayerEdit(features: Record<string, unknown>[], scrapedAt: string): string | null {
  const ceiling = Date.parse(scrapedAt);
  let latest = Number.NEGATIVE_INFINITY;

  for (const feature of features) {
    const properties = isRecord(feature.properties) ? feature.properties : {};
    const location = isRecord(properties.location) ? properties.location : {};
    for (const value of [properties.modifiedOn, location.modifiedOn, location.pqcStatusmodifiedOn]) {
      const editedAt = typeof value === "string" ? Date.parse(value) : Number.NaN;
      if (Number.isFinite(editedAt) && editedAt <= ceiling && editedAt > latest) latest = editedAt;
    }
  }

  return Number.isFinite(latest) ? new Date(latest).toISOString() : null;
}

export function extractProjectRecords(payload: unknown): Record<string, unknown>[] {
  const records = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.data)
      ? payload.data
      : null;

  if (!records) {
    throw new Error("Projects payload did not contain an array at data");
  }

  return records.map((record, index) => {
    if (!isRecord(record)) {
      throw new Error(`Projects payload record ${index} is not an object`);
    }

    return record;
  });
}

export function extractRoadLayerFeatures(payload: unknown): Record<string, unknown>[] {
  if (!isRecord(payload) || !Array.isArray(payload.features)) {
    throw new Error("Road layer payload did not contain a FeatureCollection features array");
  }

  return payload.features.map((feature, index) => {
    if (!isRecord(feature)) {
      throw new Error(`Road layer feature ${index} is not an object`);
    }

    return feature;
  });
}

export function normalizeProjects(
  records: Record<string, unknown>[],
  wardZones = new Map<string, string>(),
  referenceYear = new Date().getUTCFullYear(),
): Project[] {
  const projects = records.map((record, index) => {
    const contractor = canonicalizeContractor(record.contractorName);
    const ward = canonicalizeWard(record.ward).ward;
    const start = toBmcDate(record.startDate, referenceYear);
    const end = toBmcDate(record.endDate ?? record.estimatedCompletionDate, referenceYear);
    const startDate = start.date;
    const endDate = end.date;
    const roadName = nonEmptyString(record.roadName) ?? "";
    const status = normalizeBmcStatus(record.status, `project ${index} (${roadName || "unnamed"})`);
    const malformedDates = {
      ...(start.malformed ? { startDate: start.malformed } : {}),
      ...(end.malformed ? { endDate: end.malformed } : {}),
    };

    return {
      id: projectSlugId(roadName, ward, startDate),
      roadName,
      workCode: contractor.workCode,
      contractor: contractor.contractor,
      contractorRaw: contractor.contractorRaw,
      ward,
      zone: ward ? wardZones.get(ward) ?? null : null,
      roadType: null,
      lengthM: toFiniteNumber(record.length),
      widthM: toFiniteNumber(record.width),
      status,
      startDate,
      endDate,
      imagePath: nonEmptyString(record.completedRaodImagePath),
      hasGeometry: false,
      geometryIds: [],
      ...(Object.keys(malformedDates).length > 0 ? { malformedDates } : {}),
    } satisfies Project;
  });

  return disambiguateProjectIds(projects).sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Two BMC records can share road name, ward, and start date (BMC clears start dates when a road
 * goes On Hold or Deleted). Rather than halting the refresh, colliding records get their end date
 * appended (end dates are the stable part of BMC's records), then a counter as a last resort.
 * Permanent public ids are assigned later from the history ledger, so these are only join keys.
 */
function disambiguateProjectIds(projects: Project[]): Project[] {
  const counts = new Map<string, number>();
  for (const project of projects) counts.set(project.id, (counts.get(project.id) ?? 0) + 1);

  const used = new Set<string>();
  const ordered = [...projects].sort((a, b) =>
    projectOrderKey(a).localeCompare(projectOrderKey(b)),
  );
  for (const project of ordered) {
    let id = (counts.get(project.id) ?? 0) > 1 ? `${project.id}-${slugPart(project.endDate)}` : project.id;
    for (let suffix = 2; used.has(id); suffix += 1) id = `${project.id}-${slugPart(project.endDate)}-${suffix}`;
    used.add(id);
    project.id = id;
  }

  return projects;
}

function projectOrderKey(project: Project): string {
  return [project.id, project.endDate, project.contractor, project.workCode, project.lengthM, project.status]
    .map((part) => String(part ?? ""))
    .join("|");
}

export function normalizeRoadLayerFeatures(
  features: Record<string, unknown>[],
  referenceYear = new Date().getUTCFullYear(),
): NormalizedLayerFeature[] {
  const parseDate = (value: unknown) => toBmcDate(value, referenceYear).date;
  const withoutIds = features.map((feature, index) => {
    const properties = isRecord(feature.properties) ? feature.properties : {};
    const location = isRecord(properties.location) ? properties.location : {};
    const sourceFeatureId = nonEmptyString(properties._id);
    const locationId = nonEmptyString(location._id);
    const ward = canonicalizeWard(location.wardName);
    const explicitWorkCode = normalizeWorkCode(location.workCode);
    const contractor = canonicalizeContractor(location.contractorName, explicitWorkCode);
    const roadName = nonEmptyString(location.locationName) ?? "";
    const locationStatus = nonEmptyString(location.status);

    if (locationStatus && !isBmcStatus(locationStatus)) {
      throw new Error(
        `Unknown BMC status for road layer feature ${sourceFeatureId ?? index}: ${locationStatus}`,
      );
    }

    return {
      baseId: `road-${slugPart(locationId ?? sourceFeatureId ?? roadName ?? `feature-${index}`)}`,
      sourceFeatureId,
      geometry: normalizeMultiLineStringGeometry(feature.geometry, index),
      location: {
        roadName,
        workCode: explicitWorkCode ?? contractor.workCode,
        contractor: contractor.contractor,
        contractorRaw: contractor.contractorRaw,
        ward: ward.ward,
        zone: ward.zone ?? canonicalizeZone(location.zoneName),
        roadType: nonEmptyString(location.roadType),
        lengthM: toFiniteNumber(location.length),
        widthM: toFiniteNumber(location.width),
        status: locationStatus,
        startDate: parseDate(location.startDate),
        endDate: parseDate(location.endDate),
        timeline: normalizeProjectTimeline(location, parseDate),
        locationId,
        sourceFeatureId,
      } satisfies NormalizedLayerLocation,
    };
  });

  const baseCounts = new Map<string, number>();
  for (const feature of withoutIds) {
    baseCounts.set(feature.baseId, (baseCounts.get(feature.baseId) ?? 0) + 1);
  }

  const usedIds = new Map<string, number>();
  return withoutIds
    .map((feature, index) => {
      const needsSuffix = (baseCounts.get(feature.baseId) ?? 0) > 1;
      const geometryAnchor = JSON.stringify(feature.geometry.coordinates[0]?.[0] ?? []);
      const suffix = stableHash(
        `${feature.sourceFeatureId ?? index}|${geometryAnchor}|${JSON.stringify(feature.geometry.coordinates)}`,
      );
      const candidateId = needsSuffix ? `${feature.baseId}-${suffix}` : feature.baseId;
      const seen = usedIds.get(candidateId) ?? 0;
      usedIds.set(candidateId, seen + 1);
      const id = seen === 0 ? candidateId : `${candidateId}-${seen + 1}`;

      return {
        id,
        geometry: feature.geometry,
        location: feature.location,
      } satisfies NormalizedLayerFeature;
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function joinFeaturesToProjects(
  inputProjects: Project[],
  layerFeatures: NormalizedLayerFeature[],
): {
  projects: Project[];
  roads: RoadsGeoJson;
  stats: JoinStats;
} {
  const projects = inputProjects.map((project) => ({
    ...project,
    geometryIds: [...project.geometryIds],
  }));
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const tier1Index = buildProjectIndex(projects, true);
  const tier2Index = buildProjectIndex(projects, false);
  const stats: JoinStats = {
    tier1: 0,
    tier2: 0,
    ambiguous: 0,
    unmatched: 0,
    matched: 0,
    duplicates: 0,
    total: layerFeatures.length,
  };
  const seenGeometries = new Set<string>();
  const roadFeatures: RoadFeature[] = [];

  for (const layerFeature of layerFeatures) {
    const { project, outcome } = matchLayerFeature(layerFeature.location, tier1Index, tier2Index);

    // Features arrive sorted by id, so the lowest id of each duplicate group is the one kept.
    const geometryKey = `${project?.id ?? ""}|${JSON.stringify(layerFeature.geometry.coordinates)}`;
    if (seenGeometries.has(geometryKey)) {
      stats.duplicates += 1;
      continue;
    }
    seenGeometries.add(geometryKey);
    stats[outcome] += 1;

    const mutableProject = project ? projectById.get(project.id) : undefined;
    if (mutableProject) {
      stats.matched += 1;
      attachFeatureToProject(mutableProject, layerFeature);
    }

    roadFeatures.push({
      type: "Feature",
      properties: {
        id: layerFeature.id,
        projectId: project?.id ?? null,
      },
      geometry: layerFeature.geometry,
    });
  }

  for (const project of projects) {
    project.geometryIds = Array.from(new Set(project.geometryIds)).sort();
  }

  return {
    projects: projects.sort((a, b) => a.id.localeCompare(b.id)),
    roads: {
      type: "FeatureCollection",
      features: roadFeatures.sort((a, b) => a.properties.id.localeCompare(b.properties.id)),
    },
    stats,
  };
}

function matchLayerFeature(
  location: NormalizedLayerLocation,
  tier1Index: Map<string, Project[]>,
  tier2Index: Map<string, Project[]>,
): { project: Project | null; outcome: JoinOutcome } {
  const tier1Key = layerJoinKey(location, true);
  const tier1Matches = tier1Key ? tier1Index.get(tier1Key) ?? [] : [];
  if (tier1Matches.length === 1) return { project: tier1Matches[0] ?? null, outcome: "tier1" };
  if (tier1Matches.length > 1) return { project: null, outcome: "ambiguous" };

  const tier2Key = layerJoinKey(location, false);
  const tier2Matches = tier2Key ? tier2Index.get(tier2Key) ?? [] : [];
  if (tier2Matches.length === 1) return { project: tier2Matches[0] ?? null, outcome: "tier2" };
  return { project: null, outcome: tier2Matches.length > 1 ? "ambiguous" : "unmatched" };
}

function attachFeatureToProject(project: Project, layerFeature: NormalizedLayerFeature): void {
  const { location } = layerFeature;
  project.hasGeometry = true;
  project.geometryIds.push(layerFeature.id);
  project.workCode = project.workCode ?? location.workCode;
  project.zone = project.zone ?? location.zone;
  project.roadType = project.roadType ?? location.roadType;
  project.lengthM = project.lengthM ?? location.lengthM;
  project.widthM = project.widthM ?? location.widthM;
  if (project.status === "In Progress" && location.timeline) {
    project.timeline ??= location.timeline;
  }
}

function normalizeMultiLineStringGeometry(value: unknown, featureIndex: number): RoadFeatureGeometry {
  if (!isRecord(value) || value.type !== "MultiLineString" || !Array.isArray(value.coordinates)) {
    throw new Error(`Road layer feature ${featureIndex} is not a MultiLineString`);
  }

  return {
    type: "MultiLineString",
    coordinates: value.coordinates.map((line, lineIndex) => {
      if (!Array.isArray(line)) {
        throw new Error(`Road layer feature ${featureIndex} line ${lineIndex} is not an array`);
      }

      return line.map((point, pointIndex) => {
        if (!Array.isArray(point) || point.length < 2) {
          throw new Error(
            `Road layer feature ${featureIndex} line ${lineIndex} point ${pointIndex} is invalid`,
          );
        }

        const lng = Number(point[0]);
        const lat = Number(point[1]);
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
          throw new Error(
            `Road layer feature ${featureIndex} line ${lineIndex} point ${pointIndex} is not numeric`,
          );
        }

        return [roundCoordinate(lng), roundCoordinate(lat)];
      });
    }),
  };
}

function normalizeProjectTimeline(
  location: Record<string, unknown>,
  parseDate: (value: unknown) => string | null,
): ProjectTimeline | null {
  const timeline: ProjectTimeline = {
    excavation: {
      plannedStart: parseDate(location.excavationPlannedStartDate),
      plannedEnd: parseDate(location.excavationPlannedEndDate),
    },
    ducting: {
      plannedStart: parseDate(location.layingOfDuctPlannedStartDate),
      plannedEnd: parseDate(location.layingOfDuctPlannedEndDate),
    },
    concreting: {
      plannedStart: parseDate(location.pqcPlannedStartDate),
      plannedEnd: parseDate(location.pqcPlannedEndDate),
    },
    pqcPercentProgress: toPercentProgress(location.pqcPercentProgress),
    pqcCompletedOn: parseDate(location.completionDateOfPQC),
  };

  return hasTimelineValue(timeline) ? timeline : null;
}

function hasTimelineValue(timeline: ProjectTimeline): boolean {
  return (
    hasPhaseWindowValue(timeline.excavation) ||
    hasPhaseWindowValue(timeline.ducting) ||
    hasPhaseWindowValue(timeline.concreting) ||
    timeline.pqcPercentProgress !== null ||
    timeline.pqcCompletedOn !== null
  );
}

function hasPhaseWindowValue(window: ProjectTimeline["excavation"]): boolean {
  return window.plannedStart !== null || window.plannedEnd !== null;
}

function buildWardZoneMap(layerFeatures: NormalizedLayerFeature[]): Map<string, string> {
  const zones = new Map<string, string>();

  for (const feature of layerFeatures) {
    if (feature.location.ward && feature.location.zone && !zones.has(feature.location.ward)) {
      zones.set(feature.location.ward, feature.location.zone);
    }
  }

  return zones;
}

function buildProjectIndex(projects: Project[], includeDate: boolean): Map<string, Project[]> {
  const index = new Map<string, Project[]>();

  for (const project of projects) {
    const key = projectJoinKey(project, includeDate);
    if (!key) {
      continue;
    }

    const matches = index.get(key) ?? [];
    matches.push(project);
    index.set(key, matches);
  }

  return index;
}

function projectJoinKey(project: Project, includeDate: boolean): string | null {
  const roadName = normalizeNameForJoin(project.roadName);
  if (!roadName || !project.ward) {
    return null;
  }

  return includeDate
    ? `${roadName}|${project.ward}|${project.startDate ?? "x"}`
    : `${roadName}|${project.ward}`;
}

function layerJoinKey(location: NormalizedLayerLocation, includeDate: boolean): string | null {
  const roadName = normalizeNameForJoin(location.roadName);
  if (!roadName || !location.ward) {
    return null;
  }

  return includeDate
    ? `${roadName}|${location.ward}|${location.startDate ?? "x"}`
    : `${roadName}|${location.ward}`;
}

export function snapshotCounts(projects: Project[], roads: RoadsGeoJson): Meta["counts"] {
  const unmatchedFeatures = roads.features.filter((feature) => feature.properties.projectId === null).length;
  return {
    projects: projects.length,
    features: roads.features.length,
    matchedFeatures: roads.features.length - unmatchedFeatures,
    unmatchedFeatures,
    projectsWithGeometry: projects.filter((project) => project.hasGeometry).length,
    deletedProjects: projects.filter((project) => project.status === "Deleted").length,
  };
}

function buildMeta(
  projects: Project[],
  roads: RoadsGeoJson,
  joinStats: JoinStats,
  options: Required<BuildSnapshotOptions>,
): Meta {
  return {
    scrapedAt: options.scrapedAt,
    sources: options.sources,
    counts: snapshotCounts(projects, roads),
    validation: {
      joinMatchRate: roads.features.length === 0 ? 0 : joinStats.matched / roads.features.length,
      ambiguousJoins: joinStats.ambiguous,
      notes: [
        `Join tiers: tier1=${joinStats.tier1}, tier2=${joinStats.tier2}, ambiguous=${joinStats.ambiguous}, unmatched=${joinStats.unmatched}.`,
        `Dropped ${joinStats.duplicates} of ${joinStats.total} BMC road features that repeat identical geometry for the same project.`,
        "Road geometry coordinates are rounded to 5 decimal places and BMC geometrytype duplicates are stripped.",
        ...malformedDateNotes(projects),
      ],
    },
  };
}

function malformedDateNotes(projects: Project[]): string[] {
  const values = projects.flatMap((project) =>
    Object.entries(project.malformedDates ?? {}).map(([field, raw]) => `${project.roadName} ${field}=${raw}`),
  );
  if (values.length === 0) return [];

  return [`Excluded ${values.length} malformed BMC date(s) from calculations: ${values.slice(0, 10).join("; ")}.`];
}
