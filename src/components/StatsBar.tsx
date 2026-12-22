import { memo, type ReactNode } from "react";
import InfoTip from "@/components/InfoTip";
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
      color: "text-text-primary",
      description:
        "Distinct contractors on the roads in view. A few large firms hold most of the work, because BMC awards it in big zone-wise packages.",
    },
  ];
}

const SPARK_ROWS = 6;

/** Change since the first known week: dots stack above the line for a rise and hang below it for a fall. */
function ChangeDots({ values }: { values: (number | null | undefined)[] }) {
  const known = values.filter((v) => v != null);
  if (known.length < 2) return null;
  const [base] = known;
  const high = Math.max(...known) - base;
  const low = base - Math.min(...known);
  // One dot is at least one project or kilometre, so a small change never looks like a large one.
  const perDot = Math.max(1, (high + low) / (SPARK_ROWS - 1));
  const line = SPARK_ROWS - Math.round(low / perDot);
  const dots = values.flatMap((v, week) => {
    const count = v == null ? 0 : Math.round((v - base) / perDot);
    return Array.from({ length: Math.abs(count) }, (_, i) => {
      const y = count > 0 ? line - 0.5 - i : line + 1 + i;
      return `M${week * 1.5 + 0.75} ${y}h.001`;
    });
  });

  return (
    <svg viewBox={`0 0 13.5 ${SPARK_ROWS + 0.5}`} preserveAspectRatio="xMaxYMid" className="spark" aria-hidden="true">
      <path d={`M0 ${line + 0.25}h13.5`} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
      <path d={dots.join("")} stroke="currentColor" strokeWidth={0.66} strokeLinecap="round" />
    </svg>
  );
}

/** Groups thousands and quietens the unit after the figure. */
function StatValue({ value }: { value: number | string }) {
  if (typeof value === "number") return <span>{value.toLocaleString("en-IN")}</span>;
  const [, figure = value, unit] = /^([\d.,]+) (.*)$/.exec(value) ?? [];
  return (
    <span>
      {figure}
      {unit && <span className="stat-unit">&nbsp;{unit}</span>}
    </span>
  );
}

function StatsBar({ stats, weeks, filtered, activeDisruptions = [], onDisruptionToggle }: StatsBarProps) {
  const statItems = buildStatItems(stats);

  return (
    <section aria-label="Road disruption summary">
      {filtered && (
        <p className="mb-2 px-1 text-xs font-medium text-text-secondary">Filtered totals · Trend stays citywide</p>
      )}
      <div className="card summary-grid">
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
              className={`stat-card ${item.metric ? "headline" : ""}`}
            >
              <div className={`stat-value ${item.color}`}>
                <StatValue value={item.value} />
                {item.metric && weeks && <ChangeDots values={weeks.map(({ sample }) => sample?.[item.metric!])} />}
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
