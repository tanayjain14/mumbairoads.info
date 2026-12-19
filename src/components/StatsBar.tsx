import { memo, type ReactNode } from "react";
import InfoTip from "@/components/InfoTip";
import { TrendLine } from "@/components/CityTrend";
import { formatChange, type Metric, type Week } from "@/lib/data/trend";
import type { DisruptionStatus } from "@/lib/data/types";

interface DisruptionStats {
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
  weeks?: Week[];
  filtered?: boolean;
  activeDisruptions?: DisruptionStatus[];
  onDisruptionToggle?: (disruption: DisruptionStatus) => void;
}

interface StatItem {
  label: string;
  value: number | string;
  color: string;
  description: ReactNode;
  metric?: Metric;
  filterKey?: DisruptionStatus;
  highlight?: boolean;
}

function buildStatItems(stats: DisruptionStats): StatItem[] {
  return [
    {
      label: "Road Projects",
      metric: "projects",
      value: stats.totalProjects,
      color: "text-text-primary",
      description:
        "Projects in this view, including those without a map location. Excludes deleted projects and Completed records with conflicting dates. The CSV keeps those conflicting records.",
    },
    {
      label: "Completed",
      metric: "completed",
      value: stats.completedCount,
      color: "text-text-primary",
      description:
        "BMC marks these projects Completed. This doesn’t establish when they finished or whether the road is open.",
    },
    {
      label: "Overdue",
      metric: "overdue",
      value: stats.overdueCount,
      color: "text-accent-red",
      description:
        "BMC lists the project In Progress and past its expected end date without enough concrete progress evidence for closeout. The road may be usable.",
      filterKey: "overdue",
      highlight: stats.overdueCount > 0,
    },
    {
      label: "Disrupted",
      metric: "km",
      value: stats.disruptedKm,
      color: "text-text-primary",
      description: "Listed lengths of active and overdue projects. These are not observed traffic closures.",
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
      label: "Contractors",
      value: stats.contractors,
      color: "text-civic",
      description:
        "Distinct contractors on the roads in view. A few large firms hold most of the work, because BMC awards it in big zone-wise packages.",
    },
  ];
}

function StatsBar({ stats, weeks, filtered, activeDisruptions = [], onDisruptionToggle }: StatsBarProps) {
  const statItems = buildStatItems(stats);

  return (
    <section aria-label="Road disruption summary">
      {filtered && (
        <p className="mb-2 text-xs font-semibold text-civic">Filtered totals · Mumbai trend stays citywide</p>
      )}
      <div className="summary-grid">
        {statItems.map((item) => {
          const isFilterActive = item.filterKey && activeDisruptions.includes(item.filterKey);
          const isClickable = !!item.filterKey && !!onDisruptionToggle;
          const delta = item.metric && weeks ? formatChange(weeks, item.metric) : null;

          return (
            <div
              key={item.label}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-pressed={isClickable ? !!isFilterActive : undefined}
              onClick={isClickable ? () => onDisruptionToggle(item.filterKey!) : undefined}
              onKeyDown={
                isClickable
                  ? (e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onDisruptionToggle(item.filterKey!);
                      }
                    }
                  : undefined
              }
              className={`stat-card ${item.metric ? "headline" : ""} ${
                isFilterActive ? "stat-filter-active" : item.highlight ? "bg-accent-red/10" : ""
              } ${isClickable ? "cursor-pointer pressable hover:bg-paper" : ""}`}
            >
              <div className={`font-mono ${item.color}`}>
                {item.value}
                {item.metric && weeks && (
                  <span className={`spark ${item.metric === "overdue" ? "text-accent-red" : "text-civic"}`}>
                    <TrendLine weeks={weeks} metric={item.metric} compact />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                <span>{item.label}</span>
                <InfoTip term={item.label} hitArea="compact">
                  {item.description}
                </InfoTip>
              </div>
              {item.metric && weeks && (
                <span className="text-[11px] text-text-muted">
                  {delta === null ? "Change unavailable" : `${delta} in 4 weeks`}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default memo(StatsBar);
