"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { wardToSlug } from "@/lib/data/ward-slug";
import type { DisruptionStatus, Project, Tender } from "@/lib/data/types";
import { formatCurrency } from "@/lib/format";

interface RoadDetailPanelProps {
  project: Project;
  linkedTenders: Tender[];
  disruptionStatus: DisruptionStatus;
  daysOverdue: number;
  onClose: () => void;
}

function formatDate(date: string | null): string {
  if (!date) return "N/A";
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function getDisruptionBadge(status: DisruptionStatus) {
  switch (status) {
    case "overdue":
      return { label: "OVERDUE", cls: "bg-accent-red/20 text-accent-red border-accent-red/50" };
    case "neglected":
      return { label: "NOT STARTED", cls: "bg-accent-orange/20 text-accent-orange border-accent-orange/50" };
    case "active":
      return { label: "ACTIVE", cls: "bg-accent-green/20 text-accent-green border-accent-green/50" };
    case "completed":
      return { label: "COMPLETED", cls: "bg-accent-cyan/20 text-accent-cyan border-accent-cyan/50" };
    case "on_hold":
      return { label: "ON HOLD", cls: "bg-accent-yellow/20 text-accent-yellow border-accent-yellow/50" };
  }
}

export default function RoadDetailPanel({
  project,
  linkedTenders,
  disruptionStatus,
  daysOverdue,
  onClose,
}: RoadDetailPanelProps) {
  const badge = getDisruptionBadge(disruptionStatus);
  const wardValue = project.ward ? (
    <Link
      href={`/ward/${wardToSlug(project.ward)}`}
      className="font-medium underline underline-offset-4 transition-colors hover:text-civic"
    >
      {project.ward}
    </Link>
  ) : (
    "N/A"
  );

  return (
    <aside
      aria-label="Selected road details"
      className="fixed inset-x-0 bottom-0 z-sheet flex h-[82dvh] flex-col overflow-hidden border-t-2 border-border bg-surface shadow-[0_-2px_0_#24211c] md:static md:z-auto md:h-full md:w-96 md:border-l-2 md:border-t-0 md:shadow-none"
    >
      <div className="flex items-start justify-between gap-4 border-b-2 border-border bg-surface px-4 py-3">
        <div>
          <div className="mb-2 h-1 w-12 bg-civic md:hidden" />
          <h2 className="text-lg font-extrabold leading-tight tracking-tight">{project.roadName}</h2>
          <div className="mt-1 text-sm text-text-muted">
            {project.lengthM ? `${(project.lengthM / 1000).toFixed(2)} km` : "Length N/A"}
            {project.ward && <span className="ml-2">Ward {project.ward}</span>}
          </div>
          {project.zone && (
            <div className="text-text-muted text-xs mt-1">{project.zone}</div>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Close road details"
          className="min-h-11 min-w-11 border border-border bg-surface-elevated p-2 text-text-muted shadow-ledger transition-colors hover:text-text-primary"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto bg-paper p-4">
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
            Project Status
          </h3>
          <div className="space-y-3 border border-border bg-surface-elevated p-4 shadow-ledger">
            <div className="flex items-center justify-between">
              <span className={`border px-2 py-1 text-xs font-bold ${badge.cls}`}>
                {badge.label}
              </span>
              {daysOverdue > 0 && (
                <span className="text-xs text-accent-red font-semibold">
                  {daysOverdue}d overdue
                </span>
              )}
            </div>
            <DetailRow label="BMC Status" value={project.status} />
            <DetailRow label="Work Code" value={project.workCode ?? "N/A"} />
            <DetailRow label="Start Date" value={formatDate(project.startDate)} />
            <DetailRow label="Expected End" value={formatDate(project.endDate)} />
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
            Contractor
          </h3>
          <div className="border border-border bg-surface-elevated p-4 shadow-ledger">
            <div className="font-medium">{project.contractorRaw || project.contractor}</div>
            {project.contractorRaw !== project.contractor && (
              <div className="text-xs text-text-muted mt-1">
                Canonical: {project.contractor}
              </div>
            )}
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
            Road Details
          </h3>
          <div className="space-y-2 border border-border bg-surface-elevated p-4 shadow-ledger">
            <DetailRow label="Ward" value={wardValue} />
            <DetailRow label="Zone" value={project.zone ?? "N/A"} />
            <DetailRow label="Road Type" value={project.roadType ?? "N/A"} />
            <DetailRow label="Length" value={project.lengthM ? `${project.lengthM.toLocaleString("en-IN")} m` : "N/A"} />
            <DetailRow label="Width" value={project.widthM ? `${project.widthM.toLocaleString("en-IN")} m` : "N/A"} />
          </div>
        </div>

        {linkedTenders.length > 0 && (
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              Linked Tenders
            </h3>
            <div className="space-y-2">
              {linkedTenders.map((tender) => (
                <div key={tender.id} className="border border-border bg-surface-elevated p-3 shadow-ledger">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium leading-tight">
                      {tender.title || tender.filename}
                    </div>
                    {tender.estimatedCostRupees !== null && (
                      <span className="text-xs font-bold text-accent-green flex-shrink-0">
                        {formatCurrency(tender.estimatedCostRupees)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-text-muted mt-1">
                    {tender.filename}
                  </div>
                  {tender.executiveSummary && (
                    <div className="text-xs text-text-secondary mt-2 leading-relaxed">
                      {tender.executiveSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-text-muted">{label}</span>
      <span className="max-w-[65%] text-right text-text-secondary">{value}</span>
    </div>
  );
}
