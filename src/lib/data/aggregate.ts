import { daysOverdue, deriveDisruption } from "./derive";
import type { ContractorDossier, DisruptionStats, Project, Tender } from "./types";

export function computeStats(projects: readonly Project[], currentTodayIST: string): DisruptionStats {
  const stats: DisruptionStats = {
    total_projects: 0,
    overdue_count: 0,
    neglected_count: 0,
    active_count: 0,
    completed_count: 0,
    total_disrupted_km: 0,
  };

  for (const project of projects) {
    if (project.status === "Deleted") continue;

    stats.total_projects++;
    const disruption = deriveDisruption(project, currentTodayIST);
    const lengthKm = (project.lengthM ?? 0) / 1000;

    switch (disruption) {
      case "overdue":
        stats.overdue_count++;
        stats.total_disrupted_km += lengthKm;
        break;
      case "neglected":
        stats.neglected_count++;
        stats.total_disrupted_km += lengthKm;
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
  tenders: readonly Tender[],
  currentTodayIST: string
): ContractorDossier[] {
  const tenderStatsByContractor = new Map<string, { count: number; totalValue: number }>();

  for (const tender of tenders) {
    if (!tender.contractor) continue;

    const current = tenderStatsByContractor.get(tender.contractor) ?? { count: 0, totalValue: 0 };
    current.count++;
    current.totalValue += tender.estimatedCostRupees ?? 0;
    tenderStatsByContractor.set(tender.contractor, current);
  }

  const dossierMap = new Map<
    string,
    {
      totalProjects: number;
      completedProjects: number;
      inProgressProjects: number;
      notStartedProjects: number;
      overdueProjects: number;
      totalLengthKm: number;
      totalDaysOverdue: number;
      wards: Set<string>;
    }
  >();

  for (const project of projects) {
    if (project.status === "Deleted") continue;

    const current = dossierMap.get(project.contractor) ?? {
      totalProjects: 0,
      completedProjects: 0,
      inProgressProjects: 0,
      notStartedProjects: 0,
      overdueProjects: 0,
      totalLengthKm: 0,
      totalDaysOverdue: 0,
      wards: new Set<string>(),
    };

    current.totalProjects++;
    current.totalLengthKm += (project.lengthM ?? 0) / 1000;
    if (project.ward) current.wards.add(project.ward);

    if (project.status === "Completed") current.completedProjects++;
    if (project.status === "In Progress") current.inProgressProjects++;
    if (project.status === "Not Started") current.notStartedProjects++;

    const overdueDays = daysOverdue(project, currentTodayIST);
    if (deriveDisruption(project, currentTodayIST) === "overdue") {
      current.overdueProjects++;
      current.totalDaysOverdue += overdueDays;
    }

    dossierMap.set(project.contractor, current);
  }

  return Array.from(dossierMap.entries()).map(([name, dossier]) => {
    const tenderStats = tenderStatsByContractor.get(name);

    return {
      name,
      total_projects: dossier.totalProjects,
      completed_projects: dossier.completedProjects,
      in_progress_projects: dossier.inProgressProjects,
      not_started_projects: dossier.notStartedProjects,
      overdue_projects: dossier.overdueProjects,
      total_length_km: roundTo(dossier.totalLengthKm, 2),
      efficiency_score:
        dossier.totalProjects > 0 ? Math.round((dossier.completedProjects / dossier.totalProjects) * 100) : 0,
      wards: Array.from(dossier.wards).sort(),
      avg_days_overdue:
        dossier.overdueProjects > 0 ? Math.round(dossier.totalDaysOverdue / dossier.overdueProjects) : 0,
      linked_tenders_count: tenderStats?.count ?? 0,
      total_tender_value: tenderStats?.totalValue ?? 0,
    };
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
