import { memo } from "react";
import type { DisruptionStatus } from "@/lib/data/types";

interface DisruptionStats {
  totalProjects: number;
  overdueCount: number;
  neglectedCount: number;
  activeCount: number;
  completedCount: number;
  disruptedKm: string;
  contractors: number;
}

interface StatsBarProps {
  stats: DisruptionStats;
  activeDisruptions?: DisruptionStatus[];
  onDisruptionToggle?: (disruption: DisruptionStatus) => void;
}

function StatsBar({ stats, activeDisruptions = [], onDisruptionToggle }: StatsBarProps) {
  const statItems: {
    label: string;
    value: number | string;
    color: string;
    filterKey?: DisruptionStatus;
    highlight?: boolean;
  }[] = [
    { label: "Road Projects", value: stats.totalProjects, color: "text-accent-cyan" },
    { label: "Overdue", value: stats.overdueCount, color: "text-accent-red", filterKey: "overdue", highlight: stats.overdueCount > 0 },
    { label: "Neglected", value: stats.neglectedCount, color: "text-accent-orange", filterKey: "neglected" },
    { label: "Active Work", value: stats.activeCount, color: "text-accent-green", filterKey: "active" },
    { label: "Disrupted", value: stats.disruptedKm, color: "text-accent-yellow" },
    { label: "Contractors", value: stats.contractors, color: "text-accent-blue" },
  ];

  return (
    <div className="bg-surface border-b border-border px-6 py-3">
      <div className="flex items-center justify-between gap-3">
        {statItems.map((item) => {
          const isFilterActive = item.filterKey && activeDisruptions.includes(item.filterKey);
          const isClickable = !!item.filterKey && !!onDisruptionToggle;

          return (
            <div
              key={item.label}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              onClick={isClickable ? () => onDisruptionToggle(item.filterKey!) : undefined}
              onKeyDown={isClickable ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onDisruptionToggle(item.filterKey!);
                }
              } : undefined}
              className={`stat-card flex-1 bg-surface-elevated border rounded-lg px-3 py-3 text-center ${
                isFilterActive
                  ? 'border-accent-cyan/70 ring-1 ring-accent-cyan/30'
                  : item.highlight
                    ? 'border-accent-red/50 bg-accent-red/10'
                    : 'border-border'
              } ${isClickable ? 'cursor-pointer' : ''}`}
            >
              <div className={`text-2xl font-bold ${item.color}`}>
                {item.value}
              </div>
              <div className="text-xs text-text-muted uppercase tracking-wider mt-1">
                {item.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(StatsBar);
