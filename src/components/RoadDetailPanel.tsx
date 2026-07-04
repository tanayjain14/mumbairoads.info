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
      className="underline underline-offset-4 transition-colors hover:text-accent-cyan"
    >
      {project.ward}
    </Link>
  ) : (
    "N/A"
  );

  return (
    <div className="w-96 bg-surface border-l border-border flex flex-col h-full overflow-hidden">
      <div className="p-4 border-b border-border flex items-start justify-between">
        <div>
          <h2 className="font-semibold text-lg leading-tight">{project.roadName}</h2>
          <div className="text-text-muted text-sm mt-1">
            {project.lengthM ? `${(project.lengthM / 1000).toFixed(2)} km` : "Length N/A"}{" "}
            {project.ward && `· Ward ${project.ward}`}
          </div>
          {project.zone && (
            <div className="text-text-muted text-xs mt-1">{project.zone}</div>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Close road details"
          className="text-text-muted hover:text-text-primary transition-colors p-1"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <div>
          <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
            Project Status
          </h3>
          <div className="bg-surface-elevated border border-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold px-2 py-0.5 rounded border ${badge.cls}`}>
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
          <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
            Contractor
          </h3>
          <div className="bg-surface-elevated border border-border rounded-lg p-4">
            <div className="font-medium">{project.contractorRaw || project.contractor}</div>
            {project.contractorRaw !== project.contractor && (
              <div className="text-xs text-text-muted mt-1">
                Canonical: {project.contractor}
              </div>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
            Road Details
          </h3>
          <div className="bg-surface-elevated border border-border rounded-lg p-4 space-y-2">
            <DetailRow label="Ward" value={wardValue} />
            <DetailRow label="Zone" value={project.zone ?? "N/A"} />
            <DetailRow label="Road Type" value={project.roadType ?? "N/A"} />
            <DetailRow label="Length" value={project.lengthM ? `${project.lengthM.toLocaleString("en-IN")} m` : "N/A"} />
            <DetailRow label="Width" value={project.widthM ? `${project.widthM.toLocaleString("en-IN")} m` : "N/A"} />
          </div>
        </div>

        {linkedTenders.length > 0 && (
          <div>
            <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
              Linked Tenders
            </h3>
            <div className="space-y-2">
              {linkedTenders.map((tender) => (
                <div key={tender.id} className="bg-surface-elevated border border-border rounded-lg p-3">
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
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-text-muted">{label}</span>
      <span className="text-text-secondary text-right">{value}</span>
    </div>
  );
}
