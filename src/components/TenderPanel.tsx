"use client";

import { useState, useEffect, useMemo } from "react";

interface TenderSummary {
  id: number;
  filename: string;
  file_size_mb: number | null;
  page_count: number | null;
  status: string;
  tender_title: string | null;
  contractor_name: string | null;
  estimated_cost_rupees: number | null;
  created_at: string;
  summary: {
    executive_summary: string | null;
    key_facts: {
      tender_number?: string;
      tender_title?: string;
      issuing_authority?: string;
      estimated_cost?: number;
      earnest_money_deposit?: number;
      completion_period_days?: number;
      bid_submission_deadline?: string;
      work_location?: string;
      key_specifications?: string[];
    } | null;
    scope_of_work: string | null;
  } | null;
}

interface TenderStats {
  total_documents: number;
  completed: number;
  processing: number;
  failed: number;
  total_estimated_cost: number;
  total_pages_processed: number;
}

interface TenderPanelProps {
  onContractorClick?: (name: string) => void;
}

export default function TenderPanel({ onContractorClick }: TenderPanelProps) {
  const [tenders, setTenders] = useState<TenderSummary[]>([]);
  const [stats, setStats] = useState<TenderStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [tenderSort, setTenderSort] = useState<"newest" | "value" | "pages" | "contractor">("newest");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/tenders?status=completed", { signal: controller.signal }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetch("/api/tenders?format=stats", { signal: controller.signal }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
    ])
      .then(([tendersData, statsData]) => {
        setTenders(tendersData);
        setStats(statsData);
      })
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const sortedTenders = useMemo(() => {
    const sorted = [...tenders];
    switch (tenderSort) {
      case "newest":
        sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        break;
      case "value":
        sorted.sort((a, b) => (b.estimated_cost_rupees ?? 0) - (a.estimated_cost_rupees ?? 0));
        break;
      case "pages":
        sorted.sort((a, b) => (b.page_count ?? 0) - (a.page_count ?? 0));
        break;
      case "contractor":
        sorted.sort((a, b) => (a.contractor_name ?? "").localeCompare(b.contractor_name ?? ""));
        break;
    }
    return sorted;
  }, [tenders, tenderSort]);

  const formatCurrency = (amount: number) => {
    if (amount >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2)} Cr`;
    } else if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(2)} L`;
    }
    return `₹${amount.toLocaleString("en-IN")}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="w-6 h-6 border-2 border-accent-cyan border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Stats Header */}
      {stats && (
        <div className="p-3 bg-surface-elevated border-b border-border">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-lg font-bold text-accent-cyan">{stats.completed}</div>
              <div className="text-xs text-text-muted">Analyzed</div>
            </div>
            <div>
              <div className="text-lg font-bold text-text-secondary">
                {stats.total_pages_processed}
              </div>
              <div className="text-xs text-text-muted">Pages</div>
            </div>
            <div>
              <div className="text-lg font-bold text-accent-green">
                {stats.total_estimated_cost > 0
                  ? formatCurrency(stats.total_estimated_cost)
                  : "-"}
              </div>
              <div className="text-xs text-text-muted">Total Value</div>
            </div>
          </div>
        </div>
      )}

      {/* Sort Bar */}
      {tenders.length > 0 && (
        <div className="px-3 py-2 border-b border-border flex items-center justify-between">
          <span className="text-xs text-text-muted">{tenders.length} tenders</span>
          <select
            value={tenderSort}
            onChange={(e) => setTenderSort(e.target.value as typeof tenderSort)}
            className="px-2 py-1 bg-surface-elevated border border-border rounded text-xs text-text-secondary focus:outline-none focus:border-accent-cyan/50"
          >
            <option value="newest">Newest</option>
            <option value="value">Highest Value</option>
            <option value="pages">Most Pages</option>
            <option value="contractor">Contractor</option>
          </select>
        </div>
      )}

      {/* Tender List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {sortedTenders.length === 0 ? (
          <div className="text-center text-text-muted py-8">
            <div className="text-2xl mb-2">📄</div>
            <div>No tenders processed yet</div>
            <div className="text-xs mt-1">
              Run: npx tsx scripts/process-tender-pdf.ts
            </div>
          </div>
        ) : (
          sortedTenders.map((tender) => (
            <div
              key={tender.id}
              role="button"
              tabIndex={0}
              aria-expanded={expandedId === tender.id}
              className="bg-surface-elevated border border-border rounded-lg overflow-hidden cursor-pointer hover:border-accent-cyan/50 transition-colors"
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
              {/* Header */}
              <div className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm leading-tight truncate">
                      {tender.tender_title || tender.filename}
                    </div>
                    {tender.summary?.key_facts?.work_location && (
                      <div className="text-xs text-text-muted mt-1 truncate">
                        📍 {tender.summary.key_facts.work_location}
                      </div>
                    )}
                  </div>
                  {tender.estimated_cost_rupees !== null && (
                    <div className="text-right flex-shrink-0">
                      <div className="text-sm font-bold text-accent-green">
                        {formatCurrency(tender.estimated_cost_rupees)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Contractor */}
                {tender.contractor_name && (
                  <div className="mt-1">
                    {onContractorClick ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onContractorClick(tender.contractor_name!);
                        }}
                        className="text-xs text-accent-cyan hover:underline"
                      >
                        {tender.contractor_name}
                      </button>
                    ) : (
                      <span className="text-xs text-text-muted">{tender.contractor_name}</span>
                    )}
                  </div>
                )}

                {/* Quick Stats */}
                <div className="flex gap-3 mt-2 text-xs text-text-muted">
                  {tender.page_count !== null && <span>{tender.page_count} pages</span>}
                  {tender.summary?.key_facts?.completion_period_days && (
                    <span>{tender.summary.key_facts.completion_period_days} days</span>
                  )}
                  {tender.summary?.key_facts?.bid_submission_deadline && (
                    <span>Due: {tender.summary.key_facts.bid_submission_deadline}</span>
                  )}
                </div>
              </div>

              {/* Expanded Details */}
              {expandedId === tender.id && tender.summary && (
                <div className="border-t border-border p-3 space-y-3 bg-background/50">
                  {/* Executive Summary */}
                  {tender.summary.executive_summary && (
                    <div>
                      <div className="text-xs font-semibold text-text-muted uppercase mb-1">
                        Summary
                      </div>
                      <div className="text-xs text-text-secondary leading-relaxed">
                        {tender.summary.executive_summary}
                      </div>
                    </div>
                  )}

                  {/* Key Facts */}
                  {tender.summary.key_facts && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {tender.summary.key_facts.issuing_authority && (
                        <div>
                          <span className="text-text-muted">Authority:</span>{" "}
                          <span className="text-text-secondary">
                            {tender.summary.key_facts.issuing_authority}
                          </span>
                        </div>
                      )}
                      {tender.summary.key_facts.earnest_money_deposit !== null && (
                        <div>
                          <span className="text-text-muted">EMD:</span>{" "}
                          <span className="text-text-secondary">
                            {formatCurrency(tender.summary.key_facts.earnest_money_deposit ?? 0)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Specifications */}
                  {tender.summary.key_facts?.key_specifications &&
                    tender.summary.key_facts.key_specifications.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-text-muted uppercase mb-1">
                          Key Specs
                        </div>
                        <ul className="text-xs text-text-secondary space-y-1">
                          {tender.summary.key_facts.key_specifications
                            .slice(0, 4)
                            .map((spec, i) => (
                              <li key={i} className="flex gap-1">
                                <span className="text-accent-cyan">•</span>
                                <span>{spec}</span>
                              </li>
                            ))}
                        </ul>
                      </div>
                    )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
