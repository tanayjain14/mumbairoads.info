import { haversineDistanceMeters, pointToLineStringDistanceMeters } from "../../components/Map/distance";
import type { Project, RoadsGeoJson } from "./types";

/** Run after joining: location facts (including PQC) survive even if the trace is unusable. */
export function reconcileGeometry(projects: Project[], roads: RoadsGeoJson) {
  const seen = new Set<string>();
  const byProject = new Map<string, { ids: string[]; lines: number[][][] }>();
  let duplicates = 0, collapsed = 0;

  // Features arrive sorted by id. Keep the first copy of each line within a project.
  roads.features = roads.features.filter(({ properties: { id, projectId }, geometry }) => {
    let drawable = false;
    const kept: number[][][] = [];
    for (const line of geometry.coordinates) {
      const points = line.filter(([x, y], i) => !i || line[i - 1][0] !== x || line[i - 1][1] !== y);
      if (points.length < 2) continue;
      drawable = true;
      // Unknown project ids do not establish that two features describe the same work.
      const owner = projectId ?? `unmatched:${id}`;
      const key = [JSON.stringify(points), JSON.stringify([...points].reverse())].sort()[0];
      if (seen.has(`${owner}|${key}`)) continue;
      seen.add(`${owner}|${key}`);
      kept.push(points);
    }
    if (!kept.length) {
      if (drawable) duplicates++;
      else collapsed++;
      return false;
    }
    geometry.coordinates = kept;
    if (projectId) {
      const trace = byProject.get(projectId) ?? { ids: [], lines: [] };
      trace.ids.push(id);
      trace.lines.push(...kept);
      byProject.set(projectId, trace);
    }
    return true;
  });

  for (const p of projects) {
    const trace = byProject.get(p.id);
    p.geometryIds = trace?.ids ?? [];
    p.hasGeometry = p.geometryIds.length > 0;
    delete p.geometryWarning;
    if (!trace || !p.lengthM || p.lengthM < 0) continue;
    const { lines } = trace;
    let length = 0;
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) length += haversineDistanceMeters(line[i - 1], line[i]);
    }
    // A short patch on a long street is possible. Flag the discrepancy; never clip or move it.
    if (length > 3 * p.lengthM || length < p.lengthM / 3) p.geometryWarning = "length";
    const gap = Math.max(1000, 3 * p.lengthM);
    const far = (a: number[][], b: number[][]) => a.every(point => pointToLineStringDistanceMeters(point, b) > gap);
    if (lines.some((a, i) => lines.slice(i + 1).some(b => far(a, b) && far(b, a)))) {
      p.geometryWarning = "separated";
    }
  }
  return { duplicates, collapsed };
}
