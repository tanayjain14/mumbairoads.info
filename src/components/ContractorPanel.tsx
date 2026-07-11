"use client";

import type { ContractorDossier } from "@/lib/data/types";
import InfoTip from "@/components/InfoTip";

export type ContractorSort = "overdue" | "overdueShare" | "projects" | "volume";

interface ContractorPanelProps {
  panelId: string;
  labelledBy: string;
  sortedContractors: ContractorDossier[];
  selectedContractor: string | null;
  showAllContractors: boolean;
  contractorSort: ContractorSort;
  onContractorSortChange: (sort: ContractorSort) => void;
  onContractorSelect: (name: string | null) => void;
  onShowAllContractorsChange: (show: boolean) => void;
}

export default function ContractorPanel({
  panelId,
  labelledBy,
  sortedContractors,
  selectedContractor,
  showAllContractors,
  contractorSort,
  onContractorSortChange,
  onContractorSelect,
  onShowAllContractorsChange,
}: ContractorPanelProps) {
  return (
    <div role="tabpanel" id={panelId} aria-labelledby={labelledBy} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="border-b border-border bg-surface px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold tracking-tight">Contractor dossiers</h2>
          <select
            value={contractorSort}
            onChange={(e) => onContractorSortChange(e.target.value as ContractorSort)}
            aria-label="Sort contractors"
            className="select-control min-h-11 border border-border bg-surface-elevated text-xs font-medium text-text-secondary shadow-ledger focus:border-civic focus:outline-none"
          >
            <option value="overdue">Sort: Overdue</option>
            <option value="overdueShare">Sort: Overdue share</option>
            <option value="projects">Sort: Projects</option>
            <option value="volume">Sort: Volume</option>
          </select>
        </div>
        <p className="mt-1 text-xs text-text-muted">
          {sortedContractors.length} contractors. Click to expand details.
        </p>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto bg-paper p-4">
        {(showAllContractors ? sortedContractors : sortedContractors.slice(0, 10)).map((contractor) => {
          const headlineMetric = getHeadlineMetric(contractor, contractorSort);
          const accountabilityFragments: string[] = [];

          if (contractor.delivered_km > 0) {
            accountabilityFragments.push(`${contractor.delivered_km} km delivered`);
          }
          if (contractor.overdue_projects > 0 && contractor.avg_days_overdue > 0) {
            accountabilityFragments.push(
              `${contractor.overdue_projects} project${
                contractor.overdue_projects !== 1 ? "s" : ""
              } overdue by avg ${contractor.avg_days_overdue} days`
            );
          }

          return (
            <div
              key={contractor.name}
              role="button"
              tabIndex={0}
              aria-expanded={selectedContractor === contractor.name}
              className={`pressable cursor-pointer border bg-surface-elevated p-4 shadow-ledger transition-colors hover:border-civic ${
                contractor.overdue_projects > 0 ? "border-accent-red/30" : "border-border"
              }`}
              onClick={() =>
                onContractorSelect(contractor.name === selectedContractor ? null : contractor.name)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onContractorSelect(contractor.name === selectedContractor ? null : contractor.name);
                }
              }}
            >
              <div className="flex items-start justify-between">
                <div className="pr-2 text-sm font-semibold leading-tight">{contractor.name}</div>
                <div className="flex-shrink-0 text-right">
                  <div className={`font-mono text-lg font-semibold ${headlineMetric.tone}`}>
                    {headlineMetric.value}
                  </div>
                  <div className="flex items-center justify-end gap-1 text-xs text-text-muted">
                    <span>{headlineMetric.sublabel}</span>
                    {headlineMetric.showInfoTip && (
                      <InfoTip term="Overdue share">
                        Of this contractor&apos;s roads that were due (completed + overdue), the share currently past
                        BMC&apos;s end date without being reported complete. BMC publishes no completion dates, so this
                        measures today&apos;s backlog, not whether finished roads were delivered on time. Roads not yet
                        due, not started, or awaiting closeout are not counted.
                        Status filters on the dashboard don&apos;t change these figures; ward and contractor filters do.
                      </InfoTip>
                    )}
                  </div>
                </div>
              </div>

              {selectedContractor === contractor.name && (
                <div className="mt-3 space-y-2 border-t border-border-muted pt-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-text-muted">Volume:</span>{" "}
                      <span className="text-text-secondary">{contractor.total_length_km} km</span>
                    </div>
                    <div>
                      <span className="text-text-muted">Projects:</span>{" "}
                      <span className="text-text-secondary">{contractor.total_projects}</span>
                    </div>
                    <div>
                      <span className="text-text-muted">Completed:</span>{" "}
                      <span className="text-accent-green">{contractor.completed_projects}</span>
                    </div>
                    <div>
                      <span className="text-text-muted">In Progress:</span>{" "}
                      <span className="text-accent-green">{contractor.in_progress_projects}</span>
                    </div>
                    {contractor.awaiting_closeout_projects > 0 && (
                      <div className="col-span-2">
                        <span className="text-accent-blue">
                          Awaiting closeout: {contractor.awaiting_closeout_projects}
                        </span>
                      </div>
                    )}
                    {contractor.overdue_projects > 0 && (
                      <div className="col-span-2">
                        <span className="font-semibold text-accent-red">
                          {contractor.overdue_projects} OVERDUE
                        </span>
                        {contractor.avg_days_overdue > 0 && (
                          <span className="ml-1 text-text-muted">
                            (avg {contractor.avg_days_overdue} days overdue)
                          </span>
                        )}
                      </div>
                    )}
                    {contractor.not_started_projects > 0 && (
                      <div className="col-span-2">
                        <span className="text-accent-orange">
                          Not Started: {contractor.not_started_projects}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-text-muted">
                    Wards: {contractor.wards.slice(0, 5).join(", ")}
                    {contractor.wards.length > 5 ? ` +${contractor.wards.length - 5} more` : ""}
                  </div>
                  {contractor.linked_tenders_count > 0 && (
                    <div className="border-t border-border-muted pt-2">
                      <span className="text-xs font-semibold text-civic">
                        {contractor.linked_tenders_count} linked tender
                        {contractor.linked_tenders_count !== 1 ? "s" : ""}
                      </span>
                    </div>
                  )}
                  {accountabilityFragments.length > 0 && (
                    <div className="border-t border-border-muted pt-2">
                      <div className="text-xs font-semibold text-text-secondary">Accountability</div>
                      <div className="mt-1 text-xs text-text-muted">
                        {accountabilityFragments.join(" \u00b7 ")}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {sortedContractors.length > 10 && (
          <button
            onClick={() => onShowAllContractorsChange(!showAllContractors)}
            className="pressable min-h-11 w-full border border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-text-muted shadow-ledger transition-colors hover:border-civic hover:text-civic"
          >
            {showAllContractors ? "Show Less" : `Show All ${sortedContractors.length} Contractors`}
          </button>
        )}
      </div>
    </div>
  );
}

interface HeadlineMetric {
  value: string;
  sublabel: string;
  tone: string;
  showInfoTip: boolean;
}

function getHeadlineMetric(contractor: ContractorDossier, contractorSort: ContractorSort): HeadlineMetric {
  switch (contractorSort) {
    case "overdue":
      return {
        value: contractor.overdue_projects.toLocaleString("en-IN"),
        sublabel: "overdue roads",
        tone: contractor.overdue_projects > 0 ? "text-accent-red" : "text-text-muted",
        showInfoTip: false,
      };
    case "overdueShare":
      return {
        value: formatOverdueShare(contractor.overdue_share),
        sublabel: "currently overdue",
        tone: overdueShareTone(contractor.overdue_share),
        showInfoTip: true,
      };
    case "projects":
      return {
        value: contractor.total_projects.toLocaleString("en-IN"),
        sublabel: "projects",
        tone: "text-civic",
        showInfoTip: false,
      };
    case "volume":
      return {
        value: contractor.total_length_km.toFixed(1),
        sublabel: "km listed",
        tone: "text-civic",
        showInfoTip: false,
      };
  }
}

function formatOverdueShare(share: number | null): string {
  return share === null ? "\u2014" : `${share}%`;
}

function overdueShareTone(share: number | null): string {
  if (share === null) return "text-text-muted";
  if (share > 40) return "text-accent-red";
  if (share > 15) return "text-accent-orange";
  return "text-accent-green";
}
