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
        "Every BMC road construction or repair project in the public dashboard dataset: one contractor-assigned road stretch with a status, ward, and start/end dates. Projects BMC has marked Deleted are excluded from this view.",
    },
    {
      label: "Overdue",
      value: stats.overdueCount,
      color: "text-accent-red",
      description:
        "A road that is In Progress, past its expected end date, and whose BMC records do not yet report the road finished.",
      filterKey: "overdue",
      highlight: stats.overdueCount > 0,
    },
    {
      label: "Awaiting closeout",
      value: stats.awaitingCloseoutCount,
      color: "text-accent-blue",
      description:
        "BMC's end date has passed and the status still says In Progress, but BMC's own progress data reports the road finished \u2014 the final concrete (PQC) at 100%, or a past PQC completion date backed by near-complete progress. These roads are counted separately from overdue roads and are not treated as contractor delay or active disruption. A BMC progress photo alone does not count: BMC bulk-uploads photos onto unfinished roads too.",
      filterKey: "awaiting_closeout",
    },
    {
      label: "Not Started",
      value: stats.neglectedCount,
      color: "text-accent-orange",
      description: `BMC lists these roads in the programme but marks them Not Started, with no start date. ${stats.notStartedPastDeadlineCount.toLocaleString("en-IN")} of them are past the deadline BMC set for the road. They are flagged but not counted as overdue: BMC's Not Started status is often out of date (roads that later moved on turned out to have started before their deadline), and BMC gives no reason, such as a pending permission, for a road not starting.`,
      filterKey: "neglected",
    },
    {
      label: "Active Work",
      value: stats.activeCount,
      color: "text-accent-green",
      description:
        "A road that is In Progress and not yet past BMC's deadline for it. Roads BMC lists In Progress with no deadline at all are counted here too, since there is no date to be late against.",
      filterKey: "active",
    },
    {
      label: "Disrupted",
      value: stats.disruptedKm,
      color: "text-accent-yellow",
      description:
        "Total kilometres of road physically disrupted right now: the combined length of active and overdue works. Roads BMC has not started and roads awaiting closeout are not counted.",
    },
    {
      label: "Contractors",
      value: stats.contractors,
      color: "text-civic",
      description:
        "The distinct contractors BMC assigned to the roads currently in view, after merging work-code suffixes and punctuation variants of the same contractor. This dataset is BMC's road-concretisation programme, awarded as a few large zone-wise packages, so a small number of large infrastructure contractors account for nearly all of it.",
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
