"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import InfoTip from "@/components/InfoTip";
import {
  bmcCompletionEvidenceLabels,
  bmcConflictingEvidenceLabels,
  hasBmcDateConflict,
  isNotStartedPastDeadline,
  DAYS_OVERDUE_CAVEAT,
} from "@/lib/data/derive";
import { wardOffice } from "@/lib/data/ward-offices";
import { roadEvidence, TRAFFIC_REVIEWED_ON } from "@/lib/data/road-sources";
import { wardToSlug } from "@/lib/data/ward-slug";
import type { DisruptionStatus, Meta, PhaseWindow, Project, ProjectTimeline } from "@/lib/data/types";
import {
  bmcImageUrl,
  formatBmcDate,
  formatDateIST,
  hasInconsistentBmcDateRange,
  INCONSISTENT_BMC_DATE_RANGE_LABEL,
} from "@/lib/format";

interface RoadDetailPanelProps {
  project: Project;
  meta?: Meta;
  disruptionStatus: DisruptionStatus;
  daysOverdue: number;
  currentTodayIST: string;
  onClose: () => void;
  notInFilterView?: boolean;
}

function getDisruptionBadge(status: DisruptionStatus) {
  switch (status) {
    case "overdue":
      return { label: "OVERDUE", cls: "bg-accent-red/20 text-accent-red border-accent-red/50" };
    case "awaiting_closeout":
      return { label: "Awaiting closeout", cls: "bg-accent-blue/20 text-accent-blue border-accent-blue/50" };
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

const PHASES: { key: keyof Pick<ProjectTimeline, "excavation" | "ducting" | "concreting">; label: string }[] = [
  { key: "excavation", label: "Excavation" },
  { key: "ducting", label: "Ducting" },
  { key: "concreting", label: "Concreting" },
];

export default function RoadDetailPanel({
  project,
  meta,
  disruptionStatus,
  daysOverdue,
  currentTodayIST,
  onClose,
  notInFilterView = false,
}: RoadDetailPanelProps) {
  const { tender, order } = roadEvidence(project, currentTodayIST);
  return (
    <aside
      aria-label="Selected road details"
      className="mobile-sheet-ledger-shadow fixed inset-x-0 bottom-0 z-sheet flex h-[82dvh] flex-col overflow-hidden border-t-2 border-border bg-surface md:static md:z-auto md:h-full md:w-96 md:border-l-2 md:border-t-0"
    >
      <RoadDetailHeader project={project} notInFilterView={notInFilterView} onClose={onClose} />

      <div className="flex-1 space-y-5 overflow-y-auto bg-paper p-4">
        {order && (
          <PanelSection title={`Traffic police order ${order.number}`} bodyClassName="space-y-2 text-xs leading-5">
            <p className="font-semibold">{formatDateIST(order.from)} to {formatDateIST(order.through)}</p>
            <p>{order.restriction} {order.alternative}</p>
            <p className="text-text-secondary">
              Issued {formatDateIST(order.issuedOn)}. Reviewed {formatDateIST(TRAFFIC_REVIEWED_ON)}.
              Check signs for changes. This is not a live traffic report.
            </p>
            <a className="font-semibold text-civic underline underline-offset-4" href={order.url} target="_blank" rel="noopener noreferrer">
              Signed order (PDF, Marathi p. 1, English p. 3)
            </a>
          </PanelSection>
        )}
        <StatusSection
          project={project}
          meta={meta}
          disruptionStatus={disruptionStatus}
          daysOverdue={daysOverdue}
          currentTodayIST={currentTodayIST}
        />
        <ProgressPhoto key={project.imagePath ?? project.id} project={project} />
        {project.timeline && <TimelineBlock timeline={project.timeline} />}
        <ContractorSection project={project} />
        {tender && (
          <PanelSection title={tender.kind === "water-tender" ? "Proposed water main" : "Road bid"} bodyClassName="space-y-2 text-xs leading-5">
            <p className="font-semibold">BMC {tender.reference} · Bid sale started {formatDateIST(tender.issuedOn)}</p>
            <p className="wrap-anywhere">{tender.document}, p. {tender.page}, row {tender.row}</p>
            {tender.terms && <p>{tender.terms.summary} (p. {tender.terms.page})</p>}
            <p className="text-text-secondary">
              {tender.kind === "water-tender"
                ? "The proposal lists this road. It does not confirm a water main was installed."
                : "The bid lists this road. It does not confirm the final contract or a current guarantee."}
            </p>
          </PanelSection>
        )}
        <RoadFactsSection project={project} />
      </div>
    </aside>
  );
}

function RoadDetailHeader({
  project,
  notInFilterView,
  onClose,
}: {
  project: Project;
  notInFilterView: boolean;
  onClose: () => void;
}) {
  return (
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
        {!project.hasGeometry && (
          <p className="mt-2 text-xs font-semibold text-text-secondary">
            No map location. We couldn&apos;t match this project to a road on the map.
          </p>
        )}
        {notInFilterView && (
          <div className="mt-2 inline-flex items-center gap-1.5 border border-border-muted bg-paper px-2 py-1 text-[11px] font-medium text-text-muted">
            Not in current filter view
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close road details"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-border bg-surface-elevated text-text-muted shadow-ledger transition-colors hover:text-text-primary"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

function PanelSection({ title, bodyClassName, children }: { title: string; bodyClassName: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{title}</h3>
      <div className={`${bodyClassName} border border-border bg-surface-elevated p-4 shadow-ledger`}>{children}</div>
    </div>
  );
}

function StatusSection({
  project,
  meta,
  disruptionStatus,
  daysOverdue,
  currentTodayIST,
}: Pick<RoadDetailPanelProps, "project" | "meta" | "disruptionStatus" | "daysOverdue" | "currentTodayIST">) {
  const badge = getDisruptionBadge(disruptionStatus);
  const hasInconsistentDates = hasInconsistentBmcDateRange(project.startDate, project.endDate);
  const completionEvidence = bmcCompletionEvidenceLabels(project, currentTodayIST);
  const conflictingEvidence = bmcConflictingEvidenceLabels(project, currentTodayIST);
  const dateConflict = hasBmcDateConflict(project, currentTodayIST);

  return (
    <PanelSection title="Project Status" bodyClassName="space-y-3">
      <div className="flex items-center justify-between">
        <span className={`border px-2 py-1 text-xs font-bold ${badge.cls}`}>
          {badge.label}
        </span>
        {daysOverdue > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-red">
            <span>{daysOverdue}d overdue</span>
            <InfoTip term="Days overdue">{DAYS_OVERDUE_CAVEAT}</InfoTip>
          </span>
        )}
      </div>
      <DetailRow label="BMC Status" value={project.status} />
      {meta && (
        <p className="text-xs leading-5 text-text-muted">
          BMC list checked {formatDateIST(meta.scrapedAt)}. BMC gives no status update date for this road.
          {project.timeline && meta.roadLayerLastEditedAt && ` Latest edit anywhere in the progress data: ${formatDateIST(meta.roadLayerLastEditedAt)}.`}
        </p>
      )}
      <DetailRow label="Work Code" value={project.workCode ?? "N/A"} />
      <DetailRow
        label="Start Date"
        value={
          <span className="inline-flex items-center gap-1">
            <BmcDateText date={project.malformedDates?.startDate ?? project.startDate} />
            <InfoTip term="Start date">
              BMC records the currently scheduled work window and reschedules it in place, so work may have
              begun before this date. It is not a record of when work actually started.
            </InfoTip>
          </span>
        }
      />
      <DetailRow
        label="Expected End"
        value={
          <span className="inline-flex flex-col items-end gap-1">
            <BmcDateText date={project.malformedDates?.endDate ?? project.endDate} />
            {hasInconsistentDates && <BmcDateRangeFlag />}
          </span>
        }
      />
      {isNotStartedPastDeadline(project, currentTodayIST) && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-accent-orange">
          BMC&apos;s deadline for this road has passed and BMC still lists it Not Started. It is flagged, not counted
          as overdue: BMC&apos;s Not Started status is often out of date, and BMC gives no reason for a road not
          starting.
        </div>
      )}
      {project.status === "In Progress" && !project.endDate && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
          BMC lists no deadline for this road, so it cannot be counted as late. It is shown as active work.
        </div>
      )}
      {disruptionStatus === "awaiting_closeout" && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-civic">
          BMC&apos;s records report this road finished ({formatEvidenceList(completionEvidence)}) while its status
          remains In Progress past the end date. It is counted separately from overdue roads.
        </div>
      )}
      {disruptionStatus === "overdue" && conflictingEvidence.length > 0 && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
          BMC&apos;s records also carry {formatEvidenceList(conflictingEvidence)} for this road, but its own
          progress data does not corroborate completion, so it stays counted as overdue. BMC photos are
          bulk-uploaded and appear on unfinished roads too.
        </div>
      )}
      {dateConflict && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-accent-orange">
          BMC&apos;s dates for this road contradict its status: scheduled to start{" "}
          <BmcDateText date={project.startDate} /> yet listed &quot;{project.status}&quot;.{" "}
          {project.status === "Completed"
            ? "It is shown on the map but excluded from statistics and contractor totals."
            : "It still counts as active disruption."}
        </div>
      )}
    </PanelSection>
  );
}

function ContractorSection({ project }: { project: Project }) {
  const office = wardOffice(project.ward);
  const contractorGuaranteeEndYear = getContractorGuaranteeEndYear(project);

  return (
    <PanelSection title="Contractor and ward office" bodyClassName="space-y-3">
      <div className="font-medium">{project.contractorRaw || project.contractor}</div>
      {project.contractorRaw !== project.contractor && (
        <div className="text-xs text-text-muted mt-1">
          Standardised name: {project.contractor}
        </div>
      )}
      {contractorGuaranteeEndYear !== null && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
          <p>
            <strong className="font-semibold text-text-secondary">
              Likely under contractor guarantee until ~{contractorGuaranteeEndYear}.
            </strong>{" "}
            BMC&apos;s concretisation contracts carry a roughly 10-year defect-liability period — potholes
            appearing on this road in that window are the contractor&apos;s responsibility to repair at no public
            cost. Estimated from BMC&apos;s listed end date; individual contract terms are not published.
          </p>
          <Link
            href="/how-road-work-happens"
            className="mt-2 inline-flex font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
          >
            How road work happens in Mumbai →
          </Link>
        </div>
      )}
      {office && project.ward && (
        <div className="border-t border-border-muted pt-3 text-sm leading-relaxed text-text-secondary">
          <div>
            <span className="font-medium text-text-primary">Ward office of record:</span>{" "}
            {project.ward} — Assistant Commissioner{" "}
            <a
              href={`mailto:${office.acEmail}`}
              className="font-medium text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              {office.acEmail}
            </a>
          </div>
          <p className="mt-2 text-xs text-text-muted">
            This is the ward office responsible for roads in that ward and the official escalation contact,
            not the specific engineer on this contract, which BMC does not publish.
          </p>
        </div>
      )}
    </PanelSection>
  );
}

function RoadFactsSection({ project }: { project: Project }) {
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
    <PanelSection title="Road Details" bodyClassName="space-y-2">
      <DetailRow label="Ward" value={wardValue} />
      <DetailRow label="Zone" value={project.zone ?? "N/A"} />
      <DetailRow label="Road Type" value={project.roadType ?? "N/A"} />
      <DetailRow label="Length" value={project.lengthM ? `${project.lengthM.toLocaleString("en-IN")} m` : "N/A"} />
      <DetailRow label="Width" value={project.widthM ? `${project.widthM.toLocaleString("en-IN")} m` : "N/A"} />
    </PanelSection>
  );
}

function getContractorGuaranteeEndYear(project: Project): number | null {
  if (project.status !== "Completed" || !project.endDate) return null;

  const formattedEndDate = formatBmcDate(project.endDate);
  if (formattedEndDate.isMalformed) return null;

  return Number(project.endDate.slice(0, 4)) + 10;
}

function ProgressPhoto({ project }: { project: Project }) {
  const [failed, setFailed] = useState(false);

  if (!project.imagePath || failed) {
    return null;
  }

  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
        Progress photo (BMC)
      </h3>
      <div className="overflow-hidden border border-border bg-surface-elevated shadow-ledger">
        <Image
          src={bmcImageUrl(project.imagePath)}
          alt={`BMC progress photo for ${project.roadName}`}
          width={640}
          height={480}
          loading="lazy"
          unoptimized
          className="block aspect-4/3 w-full object-cover"
          onError={() => setFailed(true)}
        />
      </div>
    </div>
  );
}

function TimelineBlock({ timeline }: { timeline: ProjectTimeline }) {
  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
        Phase Timeline
      </h3>
      <div className="space-y-3 border border-border bg-surface-elevated p-4 shadow-ledger">
        <div className="divide-y divide-border-muted border border-border-muted">
          {PHASES.map((phase) => (
            <div key={phase.key} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 px-3 py-2 text-sm">
              <span className="font-semibold text-text-secondary">{phase.label}</span>
              <PlannedWindow phaseWindow={timeline[phase.key]} />
            </div>
          ))}
        </div>
        {timeline.pqcPercentProgress !== null && (
          <div className="space-y-2 border-t border-border-muted pt-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em] text-text-muted">
                PQC progress
                <InfoTip term="PQC progress">
                  PQC — Pavement Quality Concrete: the final concrete pavement layer, i.e. the actual concrete road
                  surface, laid last. 100% means the concrete surface is fully poured.
                </InfoTip>
              </span>
              <span className="font-mono font-semibold text-civic">
                {formatPercent(timeline.pqcPercentProgress)}%
              </span>
            </div>
            <div className="h-2 border border-border bg-paper">
              <div
                className="h-full bg-civic"
                style={{ width: `${timeline.pqcPercentProgress}%` }}
                aria-hidden="true"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PlannedWindow({ phaseWindow }: { phaseWindow: PhaseWindow }) {
  const plannedWindow = formatPlannedWindow(phaseWindow);

  if (!plannedWindow) {
    return <span className="text-right font-mono text-text-muted">—</span>;
  }

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2 text-right">
      <span className="border border-border-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
        planned
      </span>
      <span className="font-mono text-text-secondary">{plannedWindow}</span>
    </span>
  );
}

function formatPlannedWindow(phaseWindow: PhaseWindow): ReactNode | null {
  if (phaseWindow.plannedStart && phaseWindow.plannedEnd) {
    return (
      <>
        <span className="whitespace-nowrap">
          <BmcDateText date={phaseWindow.plannedStart} />
        </span>{" "}
        to{" "}
        <span className="whitespace-nowrap">
          <BmcDateText date={phaseWindow.plannedEnd} />
        </span>
      </>
    );
  }

  if (phaseWindow.plannedStart) {
    return (
      <>
        from{" "}
        <span className="whitespace-nowrap">
          <BmcDateText date={phaseWindow.plannedStart} />
        </span>
      </>
    );
  }

  if (phaseWindow.plannedEnd) {
    return (
      <>
        until{" "}
        <span className="whitespace-nowrap">
          <BmcDateText date={phaseWindow.plannedEnd} />
        </span>
      </>
    );
  }

  return null;
}

function BmcDateText({ date }: { date: string | null }) {
  const formatted = formatBmcDate(date);

  return <span title={formatted.title}>{formatted.label}</span>;
}

function BmcDateRangeFlag() {
  return <span className="text-[11px] leading-4 text-text-muted">{INCONSISTENT_BMC_DATE_RANGE_LABEL}</span>;
}

function formatEvidenceList(labels: string[]): string {
  return labels.length > 0 ? labels.join("; ") : "completion evidence";
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value);
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-text-muted">{label}</span>
      <span className="max-w-[65%] text-right text-text-secondary">{value}</span>
    </div>
  );
}
