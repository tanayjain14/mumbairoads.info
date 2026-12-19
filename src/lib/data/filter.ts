import { deriveDisruption, missedMonsoonDeadline, todayIST as getTodayIST } from "./derive";
import type { DashboardProject, DisruptionStatus, FilterState } from "./types";

export function isFilterActive(filters: FilterState): boolean {
  return (
    filters.disruptions.length > 0 ||
    filters.ward !== null ||
    filters.contractor !== null ||
    filters.monsoonMissed
  );
}

export function applyFilters(
  projects: readonly DashboardProject[],
  filters: FilterState,
  currentTodayIST = getTodayIST()
): DashboardProject[] {
  const disruptionFilter = new Set(filters.disruptions);

  return projects.filter((project) => {
    if (project.status === "Deleted") return false;

    if (filters.ward && project.ward !== filters.ward) {
      return false;
    }

    if (filters.contractor && project.contractor !== filters.contractor) {
      return false;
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

export function toggleDisruption(filters: FilterState, disruption: DisruptionStatus): FilterState {
  const disruptions = filters.disruptions.includes(disruption)
    ? filters.disruptions.filter((current) => current !== disruption)
    : [...filters.disruptions, disruption];

  return { ...filters, disruptions };
}
