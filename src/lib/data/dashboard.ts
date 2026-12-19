import type { DashboardProject, RoadSegment, RoadsGeoJson } from "./types";

export function linkRoadSegments(roads: RoadsGeoJson, projectById: ReadonlyMap<string, DashboardProject>): RoadSegment[] {
  const segments: RoadSegment[] = [];
  for (const { properties, geometry } of roads.features) {
    const project = properties.projectId === null ? null : projectById.get(properties.projectId);
    // Preserve unmatched roads, but never turn a deleted project's road into an unmatched one.
    if (project !== undefined) segments.push({ project, coordinates: geometry.coordinates });
  }
  return segments;
}
