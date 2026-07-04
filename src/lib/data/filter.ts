import { deriveDisruption, missedMonsoonDeadline, todayIST as getTodayIST } from "./derive";
import type { FilterState, Project } from "./types";

export function isFilterActive(filters: FilterState): boolean {
  return (
    filters.search !== "" ||
    filters.disruptions.length > 0 ||
    filters.ward !== null ||
    filters.contractor !== null ||
    filters.monsoonMissed
  );
}

export function getFilterKeyParts(filters: FilterState): Record<keyof FilterState, string> {
  return {
    search: filters.search,
    disruptions: filters.disruptions.join("|"),
    ward: filters.ward ?? "",
    contractor: filters.contractor ?? "",
    monsoonMissed: filters.monsoonMissed ? "monsoon" : "",
  };
}

export function applyFilters(
  projects: readonly Project[],
  filters: FilterState,
  currentTodayIST = getTodayIST()
): Project[] {
  const search = filters.search.trim().toLowerCase();
  const disruptionFilter = new Set(filters.disruptions);

  return projects.filter((project) => {
    if (project.status === "Deleted") return false;

    if (filters.ward && project.ward !== filters.ward) {
      return false;
    }

    if (filters.contractor && project.contractor !== filters.contractor) {
      return false;
    }

    if (search) {
      const haystack = `${project.roadName} ${project.contractor}`.toLowerCase();
      if (!haystack.includes(search)) {
        return false;
      }
    }

    if (disruptionFilter.size > 0) {
      const disruption = deriveDisruption(project, currentTodayIST);
      if (!disruptionFilter.has(disruption)) {
        return false;
      }
    }

    if (filters.monsoonMissed && !missedMonsoonDeadline(project, currentTodayIST)) {
      return false;
    }

    return true;
  });
}
