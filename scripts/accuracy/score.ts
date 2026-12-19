import { haversineDistanceMeters, pointToMultiLineStringDistanceMeters } from "../../src/components/Map/distance";
import type { Meta, Project, RoadsGeoJson } from "../../src/lib/data/types";

export interface Snapshot {
  projects: Project[];
  roads: RoadsGeoJson;
  meta: Meta;
}

export interface Street {
  id: string;
  ways: { points: number[][] }[];
}

const holdout = new Set(["B", "F/N", "H/W", "K/E", "M/E", "P/S", "R/N", "T"]);

function trace(lines: number[][][], street?: Street) {
  let metres = 0;
  let furthest = 0;
  const network = street?.ways.map(way => way.points);
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const length = haversineDistanceMeters(a, b);
      if (!Number.isFinite(length)) throw new Error("Invalid coordinate");
      metres += length;
      if (!network || !length) continue;
      const steps = Math.ceil(length / 20);
      for (let j = 0; j <= steps; j++) {
        const point = a.map((v, k) => v + (b[k] - v) * j / steps);
        furthest = Math.max(furthest, pointToMultiLineStringDistanceMeters(point, network));
      }
    }
  }
  return { metres, furthest, aligned: metres > 0 && furthest <= 35 };
}

function index(snapshot: Snapshot) {
  const byId = new Map(snapshot.projects.map(p => [p.id, p]));
  const features = new Map<string, number[][][]>();
  const ids = new Set<string>();
  let collapsed = 0, repeatedVertices = 0;
  if (byId.size !== snapshot.projects.length) throw new Error("Duplicate project id");
  for (const { properties: { id, projectId }, geometry } of snapshot.roads.features) {
    if (ids.has(id)) throw new Error("Duplicate feature id");
    ids.add(id);
    for (const line of geometry.coordinates) {
      if (!trace([line]).metres) collapsed++;
      repeatedVertices += line.filter(([x, y], i) => i && line[i - 1][0] === x && line[i - 1][1] === y).length;
    }
    if (!projectId) continue;
    const project = byId.get(projectId);
    if (!project?.geometryIds.includes(id)) throw new Error(`Broken geometry link: ${id}`);
    const lines = features.get(projectId) ?? [];
    lines.push(...geometry.coordinates);
    features.set(projectId, lines);
  }
  return { byId, features, collapsed, repeatedVertices };
}

function wilson(hits: number, n: number) {
  if (!n) return null;
  const p = hits / n, z = 1.96;
  const mid = p + z ** 2 / (2 * n);
  const radius = z * Math.sqrt((p * (1 - p) + z ** 2 / (4 * n)) / n);
  return [mid - radius, mid + radius].map(v => +(100 * v / (1 + z ** 2 / n)).toFixed(1));
}

export function compare(before: Snapshot, after: Snapshot, streets: Street[], developmentOnly = false) {
  if (before.meta.scrapedAt !== after.meta.scrapedAt) throw new Error("Different scrapes are not paired");
  const old = index(before), next = index(after);
  const references = new Map(streets.map(s => [s.id, s]));
  if (references.size !== streets.length || streets.some(s => !old.byId.has(s.id))) throw new Error("Bad reference ids");
  const regressions: string[] = [];
  for (const id of next.byId.keys()) if (!old.byId.has(id)) regressions.push(`extra: ${id}`);
  const rows: (Pick<Project, "id" | "ward" | "status"> & {
    group: string; reference?: Street; a: ReturnType<typeof trace>; b: ReturnType<typeof trace>;
  })[] = [];
  for (const original of before.projects) {
    const { id, ward, status } = original;
    const group = holdout.has(ward ?? "") ? "heldOut" : "development";
    if (developmentOnly && group === "heldOut") continue;
    const candidate = next.byId.get(id);
    if (!candidate) regressions.push(`removed: ${id}`);
    else {
      for (const key of ["status", "ward", "roadName", "contractor", "startDate", "endDate", "lengthM"] as const) {
        if (candidate[key] !== original[key]) regressions.push(`${key}: ${id}`);
      }
      if (original.workCode && original.workCode !== candidate.workCode) regressions.push(`changed code: ${id}`);
      if (JSON.stringify(original.timeline) !== JSON.stringify(candidate.timeline)) regressions.push(`timeline: ${id}`);
    }
    if (status === "Deleted") continue;
    const reference = references.get(id);
    const a = trace(old.features.get(id) ?? [], reference);
    const b = trace(candidate && candidate.status !== "Deleted" ? next.features.get(id) ?? [] : [], reference);
    if (b.metres < a.metres * 0.9) regressions.push(`trace loss: ${id}`);
    if (reference && a.aligned && !b.aligned) regressions.push(`lost pass: ${id}`);
    if (b.metres && !candidate?.hasGeometry) regressions.push(`hidden geometry: ${id}`);
    if (!b.metres && candidate?.hasGeometry && (!original.hasGeometry || a.metres)) regressions.push(`false map claim: ${id}`);
    rows.push({ id, ward, status, group, reference, a, b });
  }

  function summarize(set: typeof rows) {
    const labeled = set.filter(r => r.reference);
    function arm(key: "a" | "b") {
      const aligned = labeled.filter(r => r[key].aligned).length;
      const missing = labeled.filter(r => !r[key].metres).length;
      const projects = key === "a" ? old.byId : next.byId;
      return {
        drawable: set.filter(r => r[key].metres > 0).length,
        falseMapClaims: set.filter(r => !r[key].metres && projects.get(r.id)?.hasGeometry).length,
        aligned, missing, disagree: labeled.length - aligned - missing, interval95Pct: wilson(aligned, labeled.length),
      };
    }
    return {
      projects: set.length, references: labeled.length, unknown: set.length - labeled.length,
      before: arm("a"), after: arm("b"),
      gained: labeled.filter(r => !r.a.aligned && r.b.aligned).map(r => r.id),
      lost: labeled.filter(r => r.a.aligned && !r.b.aligned).map(r => r.id),
    };
  }

  function strata(key: "group" | "ward" | "status") {
    return Object.fromEntries([...new Set(rows.map(r => r[key]))].sort().map(label =>
      [label, summarize(rows.filter(r => r[key] === label))]));
  }
  return {
    total: summarize(rows), split: strata("group"), byWard: strata("ward"), byStatus: strata("status"),
    collapsedLines: [old.collapsed, next.collapsed], repeatedVertices: [old.repeatedVertices, next.repeatedVertices],
    regressions,
    unresolved: rows.filter(r => r.reference && !r.b.aligned).map(r => ({
      id: r.id, maxOffsetM: r.b.metres ? Math.round(r.b.furthest) : null,
    })),
  };
}
