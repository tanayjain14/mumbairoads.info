import { daysOverdue, deriveDisruption, isQuarantinedFromStats } from "./derive";
import type { ContractorDossier, DisruptionStats, Project, Tender } from "./types";

export function computeStats(projects: readonly Project[], currentTodayIST: string): DisruptionStats {
  const stats: DisruptionStats = {
    total_projects: 0,
    overdue_count: 0,
    awaiting_closeout_count: 0,
    neglected_count: 0,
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
    const tenderStats = tenderStatsByContractor.get(name);
    const deliveredKm = roundTo(dossier.deliveredKm, 2);
    const inProgressKm = roundTo(dossier.inProgressKm, 2);
    const totalTenderValue = tenderStats?.totalValue ?? 0;
    const dueProjects = dossier.completedProjects + dossier.overdueProjects;

    return {
      name,
      total_projects: dossier.totalProjects,
      completed_projects: dossier.completedProjects,
      in_progress_projects: dossier.inProgressProjects,
      not_started_projects: dossier.notStartedProjects,
      overdue_projects: dossier.overdueProjects,
      awaiting_closeout_projects: dossier.awaitingCloseoutProjects,
      total_length_km: roundTo(dossier.totalLengthKm, 2),
      delivered_km: deliveredKm,
      in_progress_km: inProgressKm,
      overdue_share: dueProjects > 0 ? Math.round((dossier.overdueProjects / dueProjects) * 100) : null,
      wards: Array.from(dossier.wards).sort(),
      avg_days_overdue:
        dossier.overdueProjects > 0 ? Math.round(dossier.totalDaysOverdue / dossier.overdueProjects) : 0,
      linked_tenders_count: tenderStats?.count ?? 0,
      total_tender_value: totalTenderValue,
    };
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
