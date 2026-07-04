import type { DisruptionStatus } from "@/lib/data/types";

export const MAP_LEGEND_ITEMS: { key: DisruptionStatus | "unmatched"; label: string }[] = [
  { key: "overdue", label: "Overdue" },
  { key: "awaiting_closeout", label: "Awaiting closeout" },
  { key: "neglected", label: "Not Started" },
  { key: "active", label: "Active work" },
  { key: "completed", label: "Completed" },
  { key: "on_hold", label: "On Hold" },
  { key: "unmatched", label: "No matched project" },
];

export function getStatusDisplayText(disruption: DisruptionStatus | null, overdueDays: number): string {
  switch (disruption) {
    case "overdue":
      return `OVERDUE by ${overdueDays} days`;
    case "awaiting_closeout":
      return "Awaiting closeout";
    case "neglected":
      return "Not started";
    case "active":
      return "Active work";
    case "completed":
      return "Completed";
    case "on_hold":
      return "On Hold";
    default:
      return "No matched project in BMC data";
  }
}
