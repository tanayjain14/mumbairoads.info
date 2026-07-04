import { daysOverdue, deriveDisruption } from "./derive";
import type { Project } from "./types";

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
] as const;

export function projectsToCsv(projects: readonly Project[], currentTodayIST: string): string {
  const header = CSV_COLUMNS.join(",");
  const rows = projects
    .filter((project) => project.status !== "Deleted")
    .map((project) =>
      [
        project.roadName,
        project.contractorRaw || project.contractor,
        project.ward,
        project.status,
        deriveDisruption(project, currentTodayIST),
        daysOverdue(project, currentTodayIST),
        project.startDate,
        project.endDate,
        project.lengthM,
        project.widthM,
      ]
        .map(escapeCsv)
        .join(",")
    );

  return `${BOM}${[header, ...rows].join("\n")}`;
}

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";

  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}
