import type { DashboardProject } from "@/lib/data/types";

const byName = new Intl.Collator("en-IN", { sensitivity: "base" });

interface RankedMatch<T> {
  item: T;
  label: string;
  rank: number;
}

/**
 * Drops case, punctuation, and spaces, because BMC writes the same name many ways: "S.V.Road",
 * "S.V. Road", "SV Road", and "S V Road" all compare as "svroad".
 */
export function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function searchRoads(projects: readonly DashboardProject[], query: string, limit: number): DashboardProject[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery || limit <= 0) return [];

  const matches: RankedMatch<DashboardProject>[] = [];

  for (const project of projects) {
    if (project.status === "Deleted") continue;

    const normalizedRoadName = normalizeSearchText(project.roadName);
    if (!normalizedRoadName.includes(normalizedQuery)) continue;

    matches.push({
      item: project,
      label: project.roadName,
      rank: normalizedRoadName.startsWith(normalizedQuery) ? 0 : 1,
    });
  }

  return sortAndLimit(matches, limit);
}

export function searchContractors(names: readonly string[], query: string, limit: number): string[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery || limit <= 0) return [];

  const seen = new Set<string>();
  const matches: RankedMatch<string>[] = [];

  for (const name of names) {
    const normalizedName = normalizeSearchText(name);
    if (seen.has(normalizedName)) continue;
    seen.add(normalizedName);

    if (!normalizedName.includes(normalizedQuery)) continue;

    matches.push({
      item: name,
      label: name,
      rank: normalizedName.startsWith(normalizedQuery) ? 0 : 1,
    });
  }

  return sortAndLimit(matches, limit);
}

function sortAndLimit<T>(matches: RankedMatch<T>[], limit: number): T[] {
  return matches
    .sort((a, b) => a.rank - b.rank || byName.compare(a.label, b.label))
    .slice(0, limit)
    .map((match) => match.item);
}
