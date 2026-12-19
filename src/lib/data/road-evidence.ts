import { createHash } from "node:crypto";
import tenderIndex from "./tender-index.json";
import type { Project } from "./types";

const citations: Record<string, number[]> = tenderIndex;

/** Match before filtering so the user cannot make an ambiguous project unique. */
export function bidReferences(projects: readonly Project[]) {
  const candidates = new Map<string, string | null>();
  for (const project of projects) {
    if (project.status === "Deleted" || !project.workCode || !project.ward) continue;
    const road = project.roadName.trim().toLowerCase().replace(/\s+/g, " ");
    const key = createHash("sha256").update(`${project.workCode}|${project.ward}|${road}`).digest("hex");
    if (citations[key]) candidates.set(key, candidates.has(key) ? null : project.id);
  }
  const matched = new Map<string, [page: number, row: number]>();
  for (const [key, id] of candidates) {
    if (id === null) continue;
    const [page, row] = citations[key];
    matched.set(id, [page, row]);
  }
  return matched;
}
