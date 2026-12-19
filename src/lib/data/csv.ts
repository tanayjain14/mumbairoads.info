import { daysOverdue, deriveDisruption, isNotStartedPastDeadline } from "./derive";
import type { DashboardProject, DisruptionStatus } from "./types";

const BOM = "\uFEFF";

const CSV_COLUMNS = [
  "road_name",
  "contractor_name",
  "ward",
  "status",
  "disruption_status",
  "days_overdue",
  "start_date",
  "end_date",
  "length_m",
  "width_m",
  "not_started_past_deadline",
] as const;

const FORMULA_PREFIX_CHARS = /^[=+\-@\t\r]/;

export function projectsToCsv(projects: readonly DashboardProject[], currentTodayIST: string): string {
  const header = CSV_COLUMNS.join(",");
  const rows = projects
    .filter((project) => project.status !== "Deleted")
    .map((project) =>
      [
        project.roadName,
        project.contractorRaw || project.contractor,
        project.ward,
        project.status,
        disruptionLabel(deriveDisruption(project, currentTodayIST)),
        daysOverdue(project, currentTodayIST),
        project.startDate,
        project.endDate,
        project.lengthM,
        project.widthM,
        isNotStartedPastDeadline(project, currentTodayIST) ? "yes" : "no",
      ]
        .map(escapeCsv)
        .join(",")
    );

  return `${BOM}${[header, ...rows].join("\n")}`;
}

function disruptionLabel(status: DisruptionStatus): string {
  switch (status) {
    case "overdue":
      return "Overdue";
    case "awaiting_closeout":
      return "Awaiting closeout";
    case "neglected":
      return "Not Started";
    case "active":
      return "Active";
    case "completed":
      return "Completed";
    case "on_hold":
      return "On Hold";
  }
}

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";

  const raw = String(value);
  const str = FORMULA_PREFIX_CHARS.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}
