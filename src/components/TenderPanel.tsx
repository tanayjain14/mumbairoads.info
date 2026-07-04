"use client";

import { useState, useMemo } from "react";
import type { Tender } from "@/lib/data/types";
import { formatCurrency } from "@/lib/format";

interface TenderPanelProps {
  tenders: Tender[];
  onContractorClick?: (name: string) => void;
}

export default function TenderPanel({ tenders, onContractorClick }: TenderPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [tenderSort, setTenderSort] = useState<"newest" | "value" | "pages" | "contractor">("newest");

  const stats = useMemo(() => {
    return {
      completed: tenders.length,
      total_estimated_cost: tenders.reduce((sum, tender) => sum + (tender.estimatedCostRupees ?? 0), 0),
      total_pages_processed: tenders.reduce((sum, tender) => sum + (tender.pageCount ?? 0), 0),
    };
  }, [tenders]);

  const sortedTenders = useMemo(() => {
    const sorted = [...tenders];
    switch (tenderSort) {
      case "newest":
        sorted.sort((a, b) => new Date(b.processedAt).getTime() - new Date(a.processedAt).getTime());
        break;
      case "value":
        sorted.sort((a, b) => (b.estimatedCostRupees ?? 0) - (a.estimatedCostRupees ?? 0));
        break;
      case "pages":
        sorted.sort((a, b) => (b.pageCount ?? 0) - (a.pageCount ?? 0));
        break;
      case "contractor":
        sorted.sort((a, b) => (a.contractor ?? "").localeCompare(b.contractor ?? ""));
        break;
    }
    return sorted;
  }, [tenders, tenderSort]);

  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-border bg-surface px-3 py-3">
        <div className="grid grid-cols-3 divide-x divide-border border border-border bg-surface-elevated shadow-ledger text-center">
          <div className="p-2">
            <div className="font-mono text-lg font-semibold text-civic">{stats.completed}</div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Analyzed</div>
          </div>
          <div className="p-2">
            <div className="font-mono text-lg font-semibold text-text-secondary">
              {stats.total_pages_processed}
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Pages</div>
          </div>
          <div className="p-2">
            <div className="font-mono text-lg font-semibold text-accent-green">
              {stats.total_estimated_cost > 0
                ? formatCurrency(stats.total_estimated_cost)
                : "-"}
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Total Value</div>
          </div>
        </div>
      </div>

      {tenders.length > 0 && (
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-xs text-text-muted">{tenders.length} tenders</span>
          <select
            value={tenderSort}
            onChange={(e) => setTenderSort(e.target.value as typeof tenderSort)}
            aria-label="Sort tenders"
            className="select-control min-h-11 border border-border bg-surface-elevated text-xs font-medium text-text-secondary shadow-ledger focus:border-civic focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="value">Highest Value</option>
            <option value="pages">Most Pages</option>
            <option value="contractor">Contractor</option>
          </select>
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto bg-paper p-3">
        {sortedTenders.length === 0 ? (
          <div className="border border-dashed border-border bg-surface px-4 py-8 text-center shadow-ledger">
            <div className="font-semibold text-text-secondary">No tenders processed yet</div>
            <div className="mx-auto mt-2 max-w-[28ch] text-xs leading-5 text-text-muted">
              Tender summaries will appear here when the optional tender data file is present.
            </div>
          </div>
        ) : (
          sortedTenders.map((tender) => {
            const displayContractor = tender.contractorRaw || tender.contractor;
            const filterContractor = tender.contractor || displayContractor;

            return (
              <div
                key={tender.id}
                role="button"
                tabIndex={0}
                aria-expanded={expandedId === tender.id}
                className="pressable cursor-pointer overflow-hidden border border-border bg-surface-elevated shadow-ledger transition-colors hover:border-civic"
                onClick={() =>
                  setExpandedId(expandedId === tender.id ? null : tender.id)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setExpandedId(expandedId === tender.id ? null : tender.id);
                  }
                }}
              >
                <div className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm leading-tight truncate">
                        {tender.title || tender.filename}
                      </div>
                      {tender.keyFacts.work_location && (
                        <div className="text-xs text-text-muted mt-1 truncate">
                          {tender.keyFacts.work_location}
                        </div>
                      )}
                    </div>
                    {tender.estimatedCostRupees !== null && (
                      <div className="text-right flex-shrink-0">
                        <div className="font-mono text-sm font-semibold text-accent-green">
                          {formatCurrency(tender.estimatedCostRupees)}
                        </div>
                      </div>
                    )}
                  </div>

                  {displayContractor && (
                    <div className="mt-1">
                      {onContractorClick && filterContractor ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onContractorClick(filterContractor);
                          }}
                          className="min-h-11 text-left text-xs font-semibold text-civic underline-offset-4 hover:underline"
                        >
                          {displayContractor}
                        </button>
                      ) : (
                        <span className="text-xs text-text-muted">{displayContractor}</span>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-muted">
                    {tender.pageCount !== null && <span>{tender.pageCount} pages</span>}
                    {tender.keyFacts.completion_period_days && (
                      <span>{tender.keyFacts.completion_period_days} days</span>
                    )}
                    {tender.keyFacts.bid_submission_deadline && (
                      <span>Due: {tender.keyFacts.bid_submission_deadline}</span>
                    )}
                  </div>
                </div>

                {expandedId === tender.id && (
                  <div className="space-y-3 border-t border-border-muted bg-paper p-3">
                    {tender.executiveSummary && (
                      <div>
                        <div className="text-xs font-semibold text-text-muted uppercase mb-1">
                          Summary
                        </div>
                        <div className="text-xs text-text-secondary leading-relaxed">
                          {tender.executiveSummary}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {tender.keyFacts.issuing_authority && (
                        <div>
                          <span className="text-text-muted">Authority:</span>{" "}
                          <span className="text-text-secondary">
                            {tender.keyFacts.issuing_authority}
                          </span>
                        </div>
                      )}
                      {tender.keyFacts.earnest_money_deposit !== undefined && (
                        <div>
                          <span className="text-text-muted">EMD:</span>{" "}
                          <span className="text-text-secondary">
                            {formatCurrency(tender.keyFacts.earnest_money_deposit)}
                          </span>
                        </div>
                      )}
                    </div>

                    {tender.keyFacts.key_specifications && tender.keyFacts.key_specifications.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-text-muted uppercase mb-1">
                          Key Specs
                        </div>
                        <ul className="text-xs text-text-secondary space-y-1">
                          {tender.keyFacts.key_specifications.slice(0, 4).map((spec) => (
                            <li key={spec} className="flex gap-1">
                              <span className="text-civic">-</span>
                              <span>{spec}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
