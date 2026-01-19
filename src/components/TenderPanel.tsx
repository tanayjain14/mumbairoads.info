"use client";

import { useState, useEffect } from "react";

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

export default function TenderPanel() {
  const [tenders, setTenders] = useState<TenderSummary[]>([]);
  const [stats, setStats] = useState<TenderStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/tenders?status=completed").then((r) => r.json()),
      fetch("/api/tenders?format=stats").then((r) => r.json()),
    ])
      .then(([tendersData, statsData]) => {
        setTenders(tendersData);
        setStats(statsData);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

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

      {/* Tender List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tenders.length === 0 ? (
          <div className="text-center text-text-muted py-8">
            <div className="text-2xl mb-2">📄</div>
            <div>No tenders processed yet</div>
            <div className="text-xs mt-1">
              Run: npx tsx scripts/process-tender-pdf.ts
            </div>
          </div>
        ) : (
          tenders.map((tender) => (
            <div
              key={tender.id}
              className="bg-surface-elevated border border-border rounded-lg overflow-hidden cursor-pointer hover:border-accent-cyan/50 transition-colors"
              onClick={() =>
                setExpandedId(expandedId === tender.id ? null : tender.id)
              }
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
                  {tender.estimated_cost_rupees && (
                    <div className="text-right flex-shrink-0">
                      <div className="text-sm font-bold text-accent-green">
                        {formatCurrency(tender.estimated_cost_rupees)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Stats */}
                <div className="flex gap-3 mt-2 text-xs text-text-muted">
                  {tender.page_count && <span>{tender.page_count} pages</span>}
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
                      {tender.summary.key_facts.earnest_money_deposit && (
                        <div>
                          <span className="text-text-muted">EMD:</span>{" "}
                          <span className="text-text-secondary">
                            {formatCurrency(tender.summary.key_facts.earnest_money_deposit)}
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
