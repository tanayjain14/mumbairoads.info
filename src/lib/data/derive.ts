import type { DisruptionStatus, Project } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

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
  project: Pick<Project, "status" | "endDate">,
  currentTodayIST: string
): DisruptionStatus {
  switch (project.status) {
    case "Completed":
      return "completed";
    case "On Hold":
      return "on_hold";
    case "Not Started":
      return "neglected";
    case "In Progress":
      return project.endDate && project.endDate < currentTodayIST ? "overdue" : "active";
    case "Deleted":
      // Callers must exclude Deleted projects; this is only a defensive exhaustive fallback.
      return "on_hold";
  }
}

export function monsoonDeadline(year: number): string {
  return `${year}-05-31`;
}

export function missedMonsoonDeadline(
  project: Pick<Project, "status" | "endDate">,
  currentTodayIST: string
): boolean {
  const deadline = monsoonDeadline(Number(currentTodayIST.slice(0, 4)));

  return (
    project.status === "In Progress" &&
    currentTodayIST > deadline &&
    project.endDate !== null &&
    project.endDate <= deadline
  );
}

export function daysOverdue(
  project: Pick<Project, "status" | "endDate">,
  currentTodayIST: string
): number {
  if (project.status !== "In Progress" || !project.endDate || project.endDate >= currentTodayIST) {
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
