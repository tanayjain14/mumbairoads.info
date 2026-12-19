import type { ProjectLedger } from "./ledger";
import { snapshotCounts, type DataSnapshot } from "./pipeline";
import { isBmcStatus, isPlausibleBmcYear } from "./normalization";
import type { Meta } from "./types";

export interface SnapshotValidationOptions {
  minProjects?: number;
  minFeatures?: number;
  minJoinRate?: number;
  minProjectGeometryCoverage?: number;
  bbox?: {
    minLng: number;
    maxLng: number;
    minLat: number;
    maxLat: number;
  };
}

export const DEFAULT_VALIDATION_OPTIONS = {
  minProjects: 2_000,
  // Counted after duplicate geometry is dropped (~1,950 unique of ~2,400 source features).
  minFeatures: 1_800,
  minJoinRate: 0.95,
  minProjectGeometryCoverage: 0.8,
  bbox: {
    minLng: 72.7,
    maxLng: 73.2,
    minLat: 18.8,
    maxLat: 19.4,
  },
} satisfies Required<SnapshotValidationOptions>;

export function validateSnapshot(
  snapshot: DataSnapshot,
  options: SnapshotValidationOptions = {},
): string[] {
  const config = {
    ...DEFAULT_VALIDATION_OPTIONS,
    ...options,
    bbox: {
      ...DEFAULT_VALIDATION_OPTIONS.bbox,
      ...options.bbox,
    },
  };
  const errors: string[] = [];

  if (snapshot.projects.length < config.minProjects) {
    errors.push(`Project count ${snapshot.projects.length} is below floor ${config.minProjects}`);
  }

  if (snapshot.roads.features.length < config.minFeatures) {
    errors.push(`Road feature count ${snapshot.roads.features.length} is below floor ${config.minFeatures}`);
  }

  const referenceYear = new Date(snapshot.meta.scrapedAt).getUTCFullYear();
  const projectIds = new Set<string>();
  const expectedLinks = new Map<string, string>();
  for (const project of snapshot.projects) {
    if (!project.id?.trim() || projectIds.has(project.id)) errors.push("Missing or duplicate project id");
    projectIds.add(project.id);
    if (!project.roadName?.trim() || !project.contractor?.trim()) {
      errors.push(`Project ${project.id} is missing its road name or contractor`);
    }
    if (!Array.isArray(project.geometryIds) || project.hasGeometry !== (project.geometryIds.length > 0)) {
      errors.push(`Invalid geometry references on project ${project.id}`);
    } else {
      for (const id of project.geometryIds) {
        if (expectedLinks.has(id)) errors.push(`Duplicate geometry reference ${id}`);
        expectedLinks.set(id, project.id);
      }
    }
    if (!isBmcStatus(project.status)) {
      errors.push(`Unknown status on project ${project.id}: ${String(project.status)}`);
    }
    for (const field of ["startDate", "endDate"] as const) {
      const date = project[field];
      if (date !== null && !isCalculableDate(date, referenceYear)) {
        errors.push(`Project ${project.id} has an implausible ${field} ${date}`);
      }
    }
  }

  if (snapshot.roads.type !== "FeatureCollection") errors.push("Invalid road collection");
  const featureIds = new Set<string>();
  for (const feature of snapshot.roads.features) {
    const { id, projectId } = feature.properties;
    if (!id?.trim() || featureIds.has(id)) errors.push("Missing or duplicate road feature id");
    featureIds.add(id);
    if (feature.type !== "Feature" || (expectedLinks.get(id) ?? null) !== projectId) {
      errors.push(`Road feature ${id} does not match its project`);
    }
    expectedLinks.delete(id);
    const propertyKeys = Object.keys(feature.properties).sort();
    if (propertyKeys.join(",") !== "id,projectId") {
      errors.push(
        `Road feature ${feature.properties.id ?? "(missing id)"} has non-contract properties: ${propertyKeys.join(",")}`,
      );
    }

    if (feature.geometry.type !== "MultiLineString") {
      errors.push(`Road feature ${feature.properties.id} has geometry type ${feature.geometry.type}`);
      continue;
    }

    if (!feature.geometry.coordinates.length) errors.push(`Road feature ${id} has empty geometry`);
    for (const line of feature.geometry.coordinates) {
      if (line.length < 2) errors.push(`Road feature ${id} has fewer than two points`);
      for (const point of line) {
        const [lng, lat] = point;
        if (
          !Number.isFinite(lng) || !Number.isFinite(lat) ||
          lng < config.bbox.minLng ||
          lng > config.bbox.maxLng ||
          lat < config.bbox.minLat ||
          lat > config.bbox.maxLat
        ) {
          errors.push(
            `Road feature ${feature.properties.id} coordinate [${lng},${lat}] is outside greater Mumbai bbox`,
          );
        }
      }
    }
  }

  if (expectedLinks.size) errors.push(`${expectedLinks.size} referenced road features are missing`);

  const counts = snapshotCounts(snapshot.projects, snapshot.roads);
  for (const key of Object.keys(counts) as (keyof typeof counts)[]) {
    if (snapshot.meta.counts[key] !== counts[key]) errors.push(`Incorrect meta count for ${key}`);
  }
  const stats = snapshot.joinStats;
  if (
    !stats ||
    stats.matched !== counts.matchedFeatures ||
    stats.tier1 + stats.tier2 !== stats.matched ||
    stats.ambiguous + stats.unmatched !== counts.unmatchedFeatures ||
    stats.ambiguous !== snapshot.meta.validation.ambiguousJoins ||
    stats.total - stats.duplicates - (stats.collapsed ?? 0) !== counts.features
  ) {
    errors.push("Join statistics do not match road features");
  }
  const rate = counts.features ? counts.matchedFeatures / counts.features : 0;
  if (snapshot.meta.validation.joinMatchRate !== rate) errors.push("Incorrect meta join rate");
  if (rate < config.minJoinRate) {
    errors.push(
      `Join match rate ${formatPercent(rate)} is below floor ${formatPercent(
        config.minJoinRate,
      )}`,
    );
  }

  const listedProjects = snapshot.projects.filter((project) => project.status !== "Deleted");
  const projectsWithGeometry = listedProjects.filter((project) => project.hasGeometry).length;
  if (listedProjects.length > 0) {
    const coverage = projectsWithGeometry / listedProjects.length;
    if (coverage < config.minProjectGeometryCoverage) {
      errors.push(
        `Project geometry coverage ${formatPercent(coverage)} is below floor ${formatPercent(
          config.minProjectGeometryCoverage,
        )} (${projectsWithGeometry}/${listedProjects.length} non-deleted projects)`,
      );
    }
  }

  return errors;
}

export function assertValidSnapshot(
  snapshot: DataSnapshot,
  options: SnapshotValidationOptions = {},
): void {
  const errors = validateSnapshot(snapshot, options);
  if (errors.length > 0) {
    throw new Error(`Data snapshot validation failed (${errors.length}):\n- ${errors.slice(0, 5).join("\n- ")}`);
  }
}

/** Compare permanent ids, not BMC's changing start-date keys. New rows can mask a truncated list. */
export function assertSafeReplacement(snapshot: DataSnapshot, previous: ProjectLedger, meta: Meta): void {
  if (Date.parse(snapshot.meta.scrapedAt) <= Date.parse(previous.updatedAt)) {
    throw new Error("Refusing to replace the snapshot with an older or repeated scrape");
  }
  if (meta.roadLayerLastEditedAt &&
      !(Date.parse(snapshot.meta.roadLayerLastEditedAt ?? "") >= Date.parse(meta.roadLayerLastEditedAt))) {
    throw new Error("BMC road layer lost its last edit or went backwards");
  }
  const current = previous.entries.filter((entry) => !entry.missingSince);
  if (previous.version !== 1 || current.length !== meta.counts.projects) {
    throw new Error("Existing ledger does not match the last published project count");
  }
  const byId = new Map(snapshot.projects.map((project) => [project.id, project]));
  const { counts } = snapshot.meta;
  checkDrop("known projects", current.length, current.filter((entry) => byId.has(entry.id)).length);
  checkDrop("road features", meta.counts.features, counts.features);
  checkDrop("mapped projects", meta.counts.projectsWithGeometry, counts.projectsWithGeometry);
  checkDrop("listed projects", current.length - meta.counts.deletedProjects, counts.projects - counts.deletedProjects);
  for (const field of ["startDate", "endDate", "lengthM", "ward", "workCode"] as const) {
    checkDrop(
      field,
      current.filter((entry) => entry.state[field] !== null).length,
      snapshot.projects.filter((project) => project[field] != null).length,
    );
  }

  // Completed roads legitimately lose their timelines. Compare only continuing work.
  const continuing = current.filter((entry) =>
    entry.state.pqcPercentProgress !== null && byId.get(entry.id)?.status === "In Progress",
  );
  const reported = continuing.filter((entry) => byId.get(entry.id)?.timeline?.pqcPercentProgress != null);
  checkDrop("PQC progress", continuing.length, reported.length);
}

// Over 66 snapshots BMC dropped at most four listed projects and three features per refresh.
function checkDrop(label: string, previous: number, next: number): void {
  if (next < previous * 0.99) {
    throw new Error(`Possible partial BMC response: ${label} fell from ${previous} to ${next}`);
  }
}

function isCalculableDate(date: string, referenceYear: number): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match !== null && isPlausibleBmcYear(Number(match[1]), referenceYear);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}
