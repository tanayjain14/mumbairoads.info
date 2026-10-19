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
      return hasBmcCompletionEvidence(project, currentTodayIST) ? "awaiting_closeout" : "overdue";
    case "Deleted":
      // Callers must exclude Deleted projects; this is only a defensive exhaustive fallback.
      return "on_hold";
  }
}

/**
 * Completion evidence for an otherwise overdue road is PQC progress at 100% (final
 * concrete surface fully laid), or a recorded PQC completion date that is not in the
 * future and is corroborated by near-complete progress (PQC >= 95 or unreported).
 * Photos are deliberately excluded: they are batch uploads that also appear on active
 * and not-started roads, and uncorroborated pqcCompletedOn values contradict their own
 * PQC percentage in 12 of 14 cases (decisions.md D-11; docs/government-data-gaps.md §9).
 */
export function hasBmcCompletionEvidence(
  project: CompletionEvidenceProject,
  currentTodayIST: string
): boolean {
  return bmcCompletionEvidenceLabels(project, currentTodayIST).length > 0;
}

export function bmcCompletionEvidenceLabels(
  project: CompletionEvidenceProject,
  currentTodayIST: string
): string[] {
  const timeline = project.timeline;
  if (timeline?.pqcPercentProgress === 100) return ["PQC 100%"];

  const corroboratedCompletionDate =
    timeline?.pqcCompletedOn != null &&
    timeline.pqcCompletedOn <= currentTodayIST &&
    (timeline.pqcPercentProgress == null || timeline.pqcPercentProgress >= 95);

  return corroboratedCompletionDate ? ["recorded PQC completion date"] : [];
}

/**
 * BMC signals that suggest finished work without corroborating progress data. Shown as
 * a caveat on overdue roads; they never reclassify a road out of overdue.
 */
export function bmcConflictingEvidenceLabels(
  project: CompletionEvidenceProject,
  currentTodayIST: string
): string[] {
  if (hasBmcCompletionEvidence(project, currentTodayIST)) return [];

  const labels: string[] = [];
  if (project.timeline?.pqcCompletedOn != null) {
    labels.push("a PQC completion date");
  }
  if (project.imagePath != null) {
    labels.push("a progress photo");
  }

  return labels;
}

type DateConflictProject = Pick<Project, "status" | "startDate" | "endDate">;

/**
 * BMC reschedules start dates in place (decisions.md D-12), so a record whose status
 * claims physical work while its start date sits in the future — or whose start date
 * follows its end date — contradicts itself. Completed records with a date conflict are
 * excluded from statistics and dossiers; In Progress ones stay counted as disruption.
 */
export function hasBmcDateConflict(
  project: DateConflictProject,
  currentTodayIST: string
): boolean {
  if (!project.startDate) return false;
  if (project.endDate && project.startDate > project.endDate) return true;

  return (
    (project.status === "Completed" || project.status === "In Progress") &&
    project.startDate > currentTodayIST
  );
}

export function isQuarantinedFromStats(
  project: DateConflictProject,
  currentTodayIST: string
): boolean {
  return project.status === "Completed" && hasBmcDateConflict(project, currentTodayIST);
}

/**
 * BMC still lists the road as Not Started although its deadline has passed. Flagged, never counted
 * as overdue: the status is often stale (roads that later moved on had backdated start dates
 * before their deadline), and a package deadline does not show this road was due (decisions.md D-21).
 */
export function isNotStartedPastDeadline(
  project: Pick<Project, "status" | "endDate">,
  currentTodayIST: string
): boolean {
  return project.status === "Not Started" && project.endDate !== null && project.endDate < currentTodayIST;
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
