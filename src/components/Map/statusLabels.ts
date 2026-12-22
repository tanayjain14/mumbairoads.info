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

/** The solid --status-* colours of globals.css, for drawing without a stylesheet. */
export const STATUS_COLOURS: Record<DisruptionStatus | "unmatched", Record<"dark" | "light", string>> = {
  overdue: { dark: "#ff5a4e", light: "#ee2d1f" },
  awaiting_closeout: { dark: "#6aa9e0", light: "#1462ff" },
  neglected: { dark: "#ff9a2f", light: "#ff7a00" },
  active: { dark: "#3ddc84", light: "#06a24f" },
  completed: { dark: "#70a09c", light: "#4b9aa6" },
  on_hold: { dark: "#f0d64a", light: "#e0ac00" },
  unmatched: { dark: "#7a7a80", light: "#8c8c92" },
};

/** The solid status colour used by the map, dots and charts. Text uses the text-accent-* utilities. */
export function statusColor(disruption: DisruptionStatus): string {
  return `var(--status-${disruption.replace("_", "-")})`;
}

export function getStatusDisplayText(disruption: DisruptionStatus | null, overdueDays: number): string {
  switch (disruption) {
    case "overdue":
      return `Overdue by ${overdueDays} days`;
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
