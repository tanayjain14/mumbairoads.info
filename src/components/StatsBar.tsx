import { memo, type ReactNode } from "react";
import InfoTip from "@/components/InfoTip";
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
        "Every BMC road project: one road stretch with a contractor, ward, and dates. Roads BMC has deleted are left out.",
    },
    {
      label: "Overdue",
      value: stats.overdueCount,
      color: "text-accent-red",
      description:
        "In Progress and past its expected end date, with no sign in BMC's records that the road is finished.",
      filterKey: "overdue",
      highlight: stats.overdueCount > 0,
    },
    {
      label: "Awaiting closeout",
      value: stats.awaitingCloseoutCount,
      color: "text-accent-blue",
      description:
        "Past its end date and still marked In Progress, but BMC's own data says the road is finished: the final concrete layer (PQC) is at 100% or has a past completion date. Not counted as overdue. A progress photo alone does not count.",
      filterKey: "awaiting_closeout",
    },
    {
      label: "Not Started",
      value: stats.neglectedCount,
      color: "text-accent-orange",
      description: `BMC lists these roads but has not started them. ${stats.notStartedPastDeadlineCount.toLocaleString("en-IN")} are already past their deadline. Flagged, not counted as overdue, because BMC's Not Started status is often out of date.`,
      filterKey: "neglected",
    },
    {
      label: "Active Work",
      value: stats.activeCount,
      color: "text-accent-green",
      description:
        "In Progress and not yet past its deadline. Roads with no deadline count here too.",
      filterKey: "active",
    },
    {
      label: "Disrupted",
      value: stats.disruptedKm,
      color: "text-accent-yellow",
      description:
        "Kilometres of road under work right now: active plus overdue roads.",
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
      <div className="-mx-3 overflow-x-auto px-3 md:mx-0 md:overflow-visible md:px-0">
        <div className="grid min-w-[1040px] grid-cols-7 border border-border bg-surface-elevated shadow-ledger md:min-w-0">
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
    </section>
  );
}

export default memo(StatsBar);
