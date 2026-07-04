import type { DisruptionStatus, Project } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
type CompletionEvidenceProject = Pick<Project, "imagePath" | "timeline">;
type DisruptionProject = Pick<Project, "status" | "endDate" | "imagePath" | "timeline">;

export const DAYS_OVERDUE_CAVEAT =
  "Overdue is measured against BMC's own end date for the road, which is often a shared programme deadline (e.g. the pre-monsoon target) rather than an individual contract date.";

const istDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayIST(): string {
  return istDateFormatter.format(new Date());
}

export function istDateOfInstant(iso: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`Invalid ISO instant: ${iso}`);
  }

  return istDateFormatter.format(instant);
}

export function deriveDisruption(
  project: DisruptionProject,
  currentTodayIST: string
): DisruptionStatus {
  switch (project.status) {
    case "Completed":
      return "completed";
    case "On Hold":
      return "on_hold";
    case "Not Started":
      // Keep the historical internal key; display as "Not Started" because BMC publishes no start dates.
      return "neglected";
    case "In Progress":
      if (!project.endDate || project.endDate >= currentTodayIST) return "active";
      return hasBmcCompletionEvidence(project) ? "awaiting_closeout" : "overdue";
    case "Deleted":
      // Callers must exclude Deleted projects; this is only a defensive exhaustive fallback.
      return "on_hold";
  }
}

/**
 * Treats three BMC-owned signals as completion evidence for an otherwise overdue road:
 * PQC progress at 100% means the final concrete surface is fully laid; pqcCompletedOn
 * is BMC's explicit final-concrete completion date; imagePath points to BMC's
 * LocationCompletedRoads completion photo. Any one of these means the remaining lag
 * is classified as administrative closeout rather than active contractor delay.
 */
export function hasBmcCompletionEvidence(project: CompletionEvidenceProject): boolean {
  return bmcCompletionEvidenceLabels(project).length > 0;
}

export function bmcCompletionEvidenceLabels(project: CompletionEvidenceProject): string[] {
  const labels: string[] = [];

  if (project.timeline?.pqcPercentProgress === 100) {
    labels.push("PQC 100%");
  }
  if (project.timeline?.pqcCompletedOn != null) {
    labels.push("PQC completion date");
  }
  if (project.imagePath != null) {
    labels.push("completion photo");
  }

  return labels;
}

export function monsoonDeadline(year: number): string {
  return `${year}-05-31`;
}

export function missedMonsoonDeadline(
  project: DisruptionProject,
  currentTodayIST: string
): boolean {
  const deadline = monsoonDeadline(Number(currentTodayIST.slice(0, 4)));

  return (
    deriveDisruption(project, currentTodayIST) === "overdue" &&
    currentTodayIST > deadline &&
    project.endDate !== null &&
    project.endDate <= deadline
  );
}

export function daysOverdue(
  project: DisruptionProject,
  currentTodayIST: string
): number {
  if (deriveDisruption(project, currentTodayIST) !== "overdue" || !project.endDate) {
    return 0;
  }

  const endMs = isoDateToUtcMs(project.endDate);
  const todayMs = isoDateToUtcMs(currentTodayIST);
  if (endMs === null || todayMs === null || endMs >= todayMs) {
    return 0;
  }

  return Math.floor((todayMs - endMs) / DAY_MS);
}

function isoDateToUtcMs(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;

  const [, year, month, day] = match;
  return Date.UTC(Number(year), Number(month) - 1, Number(day));
}
