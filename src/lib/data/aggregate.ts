import { daysOverdue, deriveDisruption, isNotStartedPastDeadline, isQuarantinedFromStats } from "./derive";
import type { ContractorDossier, DisruptionStats, Project } from "./types";

export function computeStats(projects: readonly Project[], currentTodayIST: string): DisruptionStats {
  const stats: DisruptionStats = {
    total_projects: 0,
    overdue_count: 0,
    awaiting_closeout_count: 0,
    neglected_count: 0,
    not_started_past_deadline_count: 0,
    active_count: 0,
    completed_count: 0,
    total_disrupted_km: 0,
  };

  for (const project of projects) {
    if (project.status === "Deleted") continue;
    if (isQuarantinedFromStats(project, currentTodayIST)) continue;

    stats.total_projects++;
    const disruption = deriveDisruption(project, currentTodayIST);
    const lengthKm = (project.lengthM ?? 0) / 1000;

    switch (disruption) {
      case "overdue":
        stats.overdue_count++;
        stats.total_disrupted_km += lengthKm;
        break;
      case "awaiting_closeout":
        stats.awaiting_closeout_count++;
        break;
      case "neglected":
        stats.neglected_count++;
        if (isNotStartedPastDeadline(project, currentTodayIST)) stats.not_started_past_deadline_count++;
        break;
      case "active":
        stats.active_count++;
        stats.total_disrupted_km += lengthKm;
        break;
      case "completed":
        stats.completed_count++;
        break;
      case "on_hold":
        break;
    }
  }

  return stats;
}

export function computeDossiers(
  projects: readonly Project[],
  currentTodayIST: string
): ContractorDossier[] {
  const dossierMap = new Map<
    string,
    {
      totalProjects: number;
      completedProjects: number;
      inProgressProjects: number;
      notStartedProjects: number;
      notStartedPastDeadlineProjects: number;
      overdueProjects: number;
      awaitingCloseoutProjects: number;
      totalLengthKm: number;
      deliveredKm: number;
      inProgressKm: number;
      totalDaysOverdue: number;
      wards: Set<string>;
    }
  >();

  for (const project of projects) {
    if (project.status === "Deleted") continue;
    if (isQuarantinedFromStats(project, currentTodayIST)) continue;

    const current = dossierMap.get(project.contractor) ?? {
      totalProjects: 0,
      completedProjects: 0,
      inProgressProjects: 0,
      notStartedProjects: 0,
      notStartedPastDeadlineProjects: 0,
      overdueProjects: 0,
      awaitingCloseoutProjects: 0,
      totalLengthKm: 0,
      deliveredKm: 0,
      inProgressKm: 0,
      totalDaysOverdue: 0,
      wards: new Set<string>(),
    };

    current.totalProjects++;
    const lengthKm = (project.lengthM ?? 0) / 1000;
    current.totalLengthKm += lengthKm;
    if (project.ward) current.wards.add(project.ward);

    if (project.status === "Completed") {
      current.completedProjects++;
      current.deliveredKm += lengthKm;
    }
    if (project.status === "In Progress") {
      current.inProgressProjects++;
      current.inProgressKm += lengthKm;
    }
    if (project.status === "Not Started") current.notStartedProjects++;
    if (isNotStartedPastDeadline(project, currentTodayIST)) current.notStartedPastDeadlineProjects++;

    const disruption = deriveDisruption(project, currentTodayIST);
    const overdueDays = daysOverdue(project, currentTodayIST);
    if (disruption === "overdue") {
      current.overdueProjects++;
      current.totalDaysOverdue += overdueDays;
    }
    if (disruption === "awaiting_closeout") current.awaitingCloseoutProjects++;

    dossierMap.set(project.contractor, current);
  }

  return Array.from(dossierMap.entries()).map(([name, dossier]) => {
    const deliveredKm = roundTo(dossier.deliveredKm, 2);
    const inProgressKm = roundTo(dossier.inProgressKm, 2);
    const dueProjects = dossier.completedProjects + dossier.overdueProjects;

    return {
      name,
      total_projects: dossier.totalProjects,
      completed_projects: dossier.completedProjects,
      in_progress_projects: dossier.inProgressProjects,
      not_started_projects: dossier.notStartedProjects,
      not_started_past_deadline_projects: dossier.notStartedPastDeadlineProjects,
      overdue_projects: dossier.overdueProjects,
      awaiting_closeout_projects: dossier.awaitingCloseoutProjects,
      total_length_km: roundTo(dossier.totalLengthKm, 2),
      delivered_km: deliveredKm,
      in_progress_km: inProgressKm,
      overdue_share: dueProjects > 0 ? Math.round((dossier.overdueProjects / dueProjects) * 100) : null,
      wards: Array.from(dossier.wards).sort(),
      avg_days_overdue:
        dossier.overdueProjects > 0 ? Math.round(dossier.totalDaysOverdue / dossier.overdueProjects) : 0,
    };
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export type DossierSort = "overdue" | "overdueShare" | "projects" | "volume";

/** Orders dossiers worst-first; a null overdue share (nothing due yet) always sorts last. */
export function sortDossiers(dossiers: readonly ContractorDossier[], sort: DossierSort): ContractorDossier[] {
  const sorted = [...dossiers];
  switch (sort) {
    case "overdue":
      return sorted.sort((a, b) => b.overdue_projects - a.overdue_projects || b.avg_days_overdue - a.avg_days_overdue);
    case "overdueShare":
      return sorted.sort(
        (a, b) =>
          compareOverdueShare(a.overdue_share, b.overdue_share) ||
          b.overdue_projects - a.overdue_projects ||
          a.name.localeCompare(b.name)
      );
    case "projects":
      return sorted.sort((a, b) => b.total_projects - a.total_projects);
    case "volume":
      return sorted.sort((a, b) => b.total_length_km - a.total_length_km);
  }
}

export function compareOverdueShare(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}
