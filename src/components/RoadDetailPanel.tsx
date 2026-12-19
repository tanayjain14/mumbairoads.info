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
import type { DashboardProject, DisruptionStatus, Meta, PhaseWindow, ProjectTimeline } from "@/lib/data/types";
import {
  bmcImageUrl,
  formatBmcDate,
  formatDateIST,
  hasInconsistentBmcDateRange,
  INCONSISTENT_BMC_DATE_RANGE_LABEL,
} from "@/lib/format";

interface RoadDetailPanelProps {
  project: DashboardProject;
  meta?: Meta;
  disruptionStatus: DisruptionStatus;
  daysOverdue: number;
  currentTodayIST: string;
  onClose: () => void;
  onSelectContractor?: (name: string) => void;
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
  onSelectContractor,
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
        <ContractorSection project={project} onSelectContractor={onSelectContractor} />
        <ProgressPhoto key={project.imagePath ?? project.id} project={project} />
        {project.timeline && <TimelineBlock timeline={project.timeline} />}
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
  project: DashboardProject;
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
  const pqcDate = project.timeline?.pqcCompletedOn;
  const tenderConflict = project.ward === "S" && project.workCode === "C-322" &&
    project.roadName === "Trolly Line Road, Bhandup Post office to Culvert, Bhandup East";

  return (
    <PanelSection title="Project Status" bodyClassName="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`border px-2 py-1 text-xs font-bold ${badge.cls}`}>
          {badge.label}
        </span>
        {daysOverdue > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-red">
            <span>{daysOverdue}d overdue by BMC dates</span>
            <InfoTip term="Days overdue">{DAYS_OVERDUE_CAVEAT}</InfoTip>
          </span>
        )}
      </div>
      <DetailRow label="BMC Status" value={project.status} />
      {meta && (
        <p className="text-xs leading-5 text-text-muted">
          BMC list checked {formatDateIST(meta.scrapedAt)}. BMC gives no status update date for this road.
          {project.timeline && ` Newest road layer edit citywide: ${formatDateIST(meta.roadLayerLastEditedAt) ?? "unknown"}.`}
        </p>
      )}
      <DetailRow label="Work Code" value={project.workCode ?? "N/A"} />
      {tenderConflict && (
        <p className="text-xs leading-5 text-accent-orange">
          BMC&apos;s E-322 bid (1 Feb 2024, file 8000061452, p. 70, row 192) lists this stretch
          under a different code. We cannot confirm which contract applies.
        </p>
      )}
      <DetailRow
        label="Scheduled start"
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
        label="Expected end"
        value={
          <span className="inline-flex flex-col items-end gap-1">
            <BmcDateText date={project.malformedDates?.endDate ?? project.endDate} />
            {hasInconsistentDates && <BmcDateRangeFlag />}
          </span>
        }
      />
      {(project.geometryWarning || project.distantGeometryIds) && (
        <p className="border-t border-border-muted pt-3 text-xs leading-5 text-accent-orange">
          {project.geometryWarning === "separated" && "BMC’s mapped segments are unusually far apart. "}
          {project.geometryWarning === "length" && "The mapped distance differs from BMC’s listed length by a factor of more than three. "}
          {project.distantGeometryIds ? (
            <>A mapped line falls more than 1 km outside Ward {project.ward} on an older ward map. We cannot verify the work site.</>
          ) : "The line may show a different stretch of road."}
        </p>
      )}
      {project.status === "Completed" && (
        <p className="border-t border-border-muted pt-3 text-xs leading-5 text-text-secondary">
          BMC’s dashboard marks this project Completed but does not publish the actual completion date.
          We cannot tell whether it finished on time.
        </p>
      )}
      {project.status === "On Hold" && project.endDate && project.endDate < currentTodayIST && (
        <p className="border-t border-border-muted pt-3 text-xs leading-5 text-text-secondary">
          The deadline has passed. BMC lists this project as On Hold. Only projects listed as
          In Progress can count as overdue.
        </p>
      )}
      {isNotStartedPastDeadline(project, currentTodayIST) && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-accent-orange">
          BMC&apos;s deadline for this road has passed and BMC still lists it Not Started. It is flagged, not counted
          as overdue: BMC&apos;s Not Started status is often out of date, and BMC gives no reason for a road not
          starting.
        </div>
      )}
      {project.status === "In Progress" && !project.endDate && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
          {project.malformedDates?.endDate ? "BMC’s deadline is invalid." : "BMC lists no deadline."}{" "}
          We count this project as active. We cannot tell whether it is late.
        </div>
      )}
      {disruptionStatus === "overdue" && (
        <p className="border-t border-border-muted pt-3 text-xs leading-5 text-text-secondary">
          BMC still lists this project as In Progress past its deadline. Its records do not confirm
          completion. Work may have moved on since the last update.
        </p>
      )}
      {project.status === "In Progress" && project.timeline?.pqcPercentProgress == null && (
        <p className="text-xs leading-5 text-text-muted">
          Concrete surface progress (PQC) is unknown. That does not mean zero progress.
        </p>
      )}
      {project.status === "In Progress" && project.timeline?.pqcPercentProgress === 0 && (
        <p className="text-xs leading-5 text-text-secondary">
          BMC reports 0% for the concrete surface (PQC). Earlier work such as excavation may
          already be underway.
        </p>
      )}
      {project.status === "In Progress" && completionEvidence.length > 0 && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-civic">
          BMC still lists this project as In Progress. The concrete surface record
          ({completionEvidence.join("; ")}{pqcDate && pqcDate <= currentTodayIST && <>, <BmcDateText date={pqcDate} /></>})
          does not confirm the whole project is finished.
          {disruptionStatus === "awaiting_closeout" && " The deadline has passed. This project is counted separately from overdue roads."}
        </div>
      )}
      {pqcDate && (pqcDate > currentTodayIST || completionEvidence.length === 0) && (
        <p className="border-t border-border-muted pt-3 text-xs leading-5 text-accent-orange">
          BMC lists <BmcDateText date={pqcDate} /> for concrete surface completion, but{" "}
          {pqcDate > currentTodayIST ? "that date is in the future" : "reported progress is below 95%"}.
          We do not use that date as evidence of completion.
        </p>
      )}
      {disruptionStatus === "overdue" && project.imagePath && conflictingEvidence.length > 0 && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
          A progress photo alone does not confirm completion. BMC uploads photos in batches,
          including on unfinished roads. This project still counts as overdue.
        </div>
      )}
      {dateConflict && (project.status === "Completed" || project.status === "In Progress") && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-accent-orange">
          {!hasInconsistentDates && (
            <>
              BMC&apos;s dates for this road contradict its status: scheduled to start{" "}
              <BmcDateText date={project.startDate} /> yet listed &quot;{project.status}&quot;.{" "}
            </>
          )}
          {project.status === "Completed"
            ? "This record is excluded from statistics and contractor totals."
            : "It still counts as active disruption."}
        </div>
      )}
    </PanelSection>
  );
}

function ContractorSection({ project, onSelectContractor }: Pick<RoadDetailPanelProps, "project" | "onSelectContractor">) {
  const office = wardOffice(project.ward);

  return (
    <PanelSection title="Contractor and ward office" bodyClassName="space-y-3">
      <div className="font-medium">{project.contractorRaw || project.contractor || "Contractor unknown"}</div>
      {project.contractor && project.contractorRaw !== project.contractor && (
        <div className="text-xs text-text-muted mt-1">
          Standardised name: {project.contractor}
        </div>
      )}
      {project.contractor && onSelectContractor && (
        <button className="text-sm font-semibold text-civic hover:underline" onClick={() => onSelectContractor(project.contractor)}>View contractor and roads →</button>
      )}
      <p className="text-xs text-text-muted">Street cost: not in BMC’s road data.</p>
      <p className="text-sm">Report a problem to BMC on <a className="text-civic underline" href="tel:1916">1916</a>. Give the road name and ward, and keep your complaint number.</p>
      {project.status === "Completed" && (
        <div className="border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
          <p>
            Contract terms vary. The scheduled end date cannot establish when the contractor guarantee expires.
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

function RoadFactsSection({ project }: { project: DashboardProject }) {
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

function ProgressPhoto({ project }: { project: DashboardProject }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  if (!project.imagePath) return null;
  if (state === "failed") {
    return (
      <div className="flex items-center justify-between gap-3 border border-border bg-surface px-3 text-xs text-text-secondary">
        <span role="status">BMC photo unavailable.</span>
        <button
          type="button"
          className="pressable min-h-11 shrink-0 font-semibold text-civic underline underline-offset-4"
          onClick={() => setState("loading")}
        >
          Retry photo
        </button>
      </div>
    );
  }

  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
        Progress photo (BMC)
      </h3>
      <div className="relative overflow-hidden border border-border bg-surface-elevated shadow-ledger">
        {state === "loading" && (
          <span className="absolute inset-0 grid place-items-center text-xs text-text-muted">Loading photo…</span>
        )}
        <Image
          src={bmcImageUrl(project.imagePath)}
          alt={`BMC progress photo for ${project.roadName}`}
          width={640}
          height={480}
          loading="lazy"
          unoptimized
          className="block aspect-4/3 w-full object-cover"
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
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
                  PQC stands for Pavement Quality Concrete, the actual concrete road surface.
                  At 100%, BMC reports that layer poured. Other work may remain.
                </InfoTip>
              </span>
              <span className="font-mono font-semibold text-civic">
                {timeline.pqcPercentProgress}%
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
      {hasInconsistentBmcDateRange(phaseWindow.plannedStart, phaseWindow.plannedEnd) && <BmcDateRangeFlag />}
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

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-text-muted">{label}</span>
      <span className="max-w-[65%] text-right text-text-secondary">{value}</span>
    </div>
  );
}
