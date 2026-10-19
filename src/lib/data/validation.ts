import type { DataSnapshot } from "./pipeline";
import { isBmcStatus, isPlausibleBmcYear } from "./normalization";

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
  for (const project of snapshot.projects) {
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

  for (const feature of snapshot.roads.features) {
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

    for (const line of feature.geometry.coordinates) {
      for (const point of line) {
        const [lng, lat] = point;
        if (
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

  if (snapshot.meta.validation.joinMatchRate < config.minJoinRate) {
    errors.push(
      `Join match rate ${formatPercent(snapshot.meta.validation.joinMatchRate)} is below floor ${formatPercent(
        config.minJoinRate,
      )}`,
    );
  }

  if (snapshot.meta.counts.matchedFeatures + snapshot.meta.counts.unmatchedFeatures !== snapshot.meta.counts.features) {
    errors.push("Meta matchedFeatures + unmatchedFeatures does not equal total features");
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
    throw new Error(`Data snapshot validation failed:\n- ${errors.join("\n- ")}`);
  }
}

function isCalculableDate(date: string, referenceYear: number): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match !== null && isPlausibleBmcYear(Number(match[1]), referenceYear);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}
