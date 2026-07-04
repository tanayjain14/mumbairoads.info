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
    { label: "Road Projects", value: stats.totalProjects, color: "text-text-primary" },
    { label: "Overdue", value: stats.overdueCount, color: "text-accent-red", filterKey: "overdue", highlight: stats.overdueCount > 0 },
    { label: "Neglected", value: stats.neglectedCount, color: "text-accent-orange", filterKey: "neglected" },
    { label: "Active Work", value: stats.activeCount, color: "text-accent-green", filterKey: "active" },
    { label: "Disrupted", value: stats.disruptedKm, color: "text-accent-yellow" },
    { label: "Contractors", value: stats.contractors, color: "text-civic" },
  ];

  return (
    <section className="border-b-2 border-border bg-surface px-3 py-1.5 md:px-6 md:py-2" aria-label="Road disruption summary">
      <div className="-mx-3 overflow-x-auto px-3 md:mx-0 md:overflow-visible md:px-0">
        <div className="grid min-w-[820px] grid-cols-6 divide-x divide-border border border-border bg-surface-elevated shadow-ledger md:min-w-0">
        {statItems.map((item) => {
          const isFilterActive = item.filterKey && activeDisruptions.includes(item.filterKey);
          const isClickable = !!item.filterKey && !!onDisruptionToggle;

          return (
            <div
              key={item.label}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-pressed={isClickable ? !!isFilterActive : undefined}
              onClick={isClickable ? () => onDisruptionToggle(item.filterKey!) : undefined}
              onKeyDown={isClickable ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onDisruptionToggle(item.filterKey!);
                }
              } : undefined}
              className={`stat-card min-h-14 border-0 bg-surface-elevated px-2.5 py-2 text-left md:min-h-[72px] md:px-3 md:py-3 ${
                isFilterActive
                  ? 'border-civic bg-[#f7e3ec] ring-1 ring-inset ring-civic/25'
                  : item.highlight
                    ? 'border-accent-red/50 bg-accent-red/10'
                    : 'border-border'
              } ${isClickable ? 'cursor-pointer pressable hover:bg-paper' : ''}`}
            >
              <div className={`font-mono text-xl font-semibold leading-none md:text-[1.7rem] ${item.color}`}>
                {item.value}
              </div>
              <div className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted md:mt-2 md:text-[11px]">
                {item.label}
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </section>
  );
}

export default memo(StatsBar);
