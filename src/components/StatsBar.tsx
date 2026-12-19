import { memo, type ReactNode } from "react";
import InfoTip from "@/components/InfoTip";
import type { DisruptionStatus } from "@/lib/data/types";

interface DisruptionStats {
  coverage: string;
  totalProjects: number;
  overdueCount: number;
  awaitingCloseoutCount: number;
  neglectedCount: number;
  notStartedPastDeadlineCount: number;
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

interface StatItem {
  label: string;
  value: number | string;
  color: string;
  description: ReactNode;
  filterKey?: DisruptionStatus;
  highlight?: boolean;
}

function buildStatItems(stats: DisruptionStats): StatItem[] {
  return [
    {
      label: "Road Projects",
      value: stats.totalProjects,
      color: "text-text-primary",
      description:
        "Projects in this view, including those without a map location. Excludes deleted projects and Completed records with conflicting dates. The CSV keeps those conflicting records.",
    },
    {
      label: "Overdue",
      value: stats.overdueCount,
      color: "text-accent-red",
      description:
        "BMC lists the project In Progress and past its expected end date without enough concrete progress evidence for closeout. The road may be usable.",
      filterKey: "overdue",
      highlight: stats.overdueCount > 0,
    },
    {
      label: "Awaiting closeout",
      value: stats.awaitingCloseoutCount,
      color: "text-accent-blue",
      description:
        "Past its deadline and still In Progress. The final concrete layer (PQC) is at 100% or has a past completion date with at least 95% progress or none reported. This doesn’t confirm the road is open. A progress photo alone does not count.",
      filterKey: "awaiting_closeout",
    },
    {
      label: "Not Started",
      value: stats.neglectedCount,
      color: "text-accent-orange",
      description: `BMC still lists these projects as Not Started. ${stats.notStartedPastDeadlineCount.toLocaleString("en-IN")} are past their deadline. We flag these separately because the status may be out of date.`,
      filterKey: "neglected",
    },
    {
      label: "Active Work",
      value: stats.activeCount,
      color: "text-accent-green",
      description:
        "In Progress with a deadline today or later, or no usable deadline. Without a deadline we can’t tell whether the work is late.",
      filterKey: "active",
    },
    {
      label: "Disrupted",
      value: stats.disruptedKm,
      color: "text-accent-yellow",
      description:
        "Listed lengths of active and overdue projects. These are not observed traffic closures.",
    },
    {
      label: "Contractors",
      value: stats.contractors,
      color: "text-civic",
      description:
        "Distinct contractors on the roads in view. A few large firms hold most of the work, because BMC awards it in big zone-wise packages.",
    },
  ];
}

function StatsBar({ stats, activeDisruptions = [], onDisruptionToggle }: StatsBarProps) {
  const statItems = buildStatItems(stats);

  return (
    <section className="border-b-2 border-border bg-surface px-3 py-1.5 md:px-6 md:py-2" aria-label="Road disruption summary">
      <div className="-mx-3 overflow-x-auto px-3 md:mx-0 md:px-0 xl:overflow-visible">
        <div className="grid min-w-[1040px] grid-cols-7 border border-border bg-surface-elevated shadow-ledger md:min-w-[1100px] xl:min-w-0">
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
                className={`stat-card min-h-14 border-l border-border bg-surface-elevated px-2.5 py-2 text-left first:border-l-0 md:min-h-[72px] md:px-3 md:py-3 ${
                  isFilterActive ? "stat-filter-active" : item.highlight ? "bg-accent-red/10" : ""
                } ${isClickable ? "cursor-pointer pressable hover:bg-paper" : ""}`}
              >
                <div className={`font-mono text-xl font-semibold leading-none md:text-[1.7rem] ${item.color}`}>
                  {item.value}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted md:mt-2 md:text-[11px]">
                  <span>{item.label}</span>
                  <InfoTip term={item.label} hitArea="compact">{item.description}</InfoTip>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p aria-label="Project coverage" className="mt-1.5 text-xs leading-4 text-text-secondary">
        {stats.coverage}
      </p>
    </section>
  );
}

export default memo(StatsBar);
