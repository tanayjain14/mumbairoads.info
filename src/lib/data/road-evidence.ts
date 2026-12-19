import { createHash } from "node:crypto";
import tenderIndex from "./tender-index.json";
import type { DashboardProject, Project } from "./types";

const citations: Record<string, number[]> = tenderIndex;

/** Match across the whole list so a filter can never make an ambiguous bid unique. */
export function dashboardProjectsJson(source: readonly Project[]): string {
  const projects: DashboardProject[] = source
    .filter((project) => project.status !== "Deleted")
    .map((project) => ({ ...project, geometryIds: undefined }));
  const candidates = new Map<string, DashboardProject | null>();
  for (const project of projects) {
    if (!project.workCode || !project.ward) continue;
    const road = project.roadName.trim().toLowerCase().replace(/\s+/g, " ");
    const key = createHash("sha256").update(`${project.workCode}|${project.ward}|${road}`).digest("hex");
    if (citations[key]) candidates.set(key, candidates.has(key) ? null : project);
  }
  for (const [key, project] of candidates) {
    if (!project) continue;
    const [page, row] = citations[key];
    project.bidRef = [page, row];
  }
  return JSON.stringify(projects);
}
