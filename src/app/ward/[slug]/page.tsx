import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DataProvenance from "@/components/DataProvenance";
import ThemeToggle from "@/components/ThemeToggle";
import { StatsGrid, formatDate } from "@/components/report/ReportPrimitives";
import { computeDossiers, computeStats } from "@/lib/data/aggregate";
import { daysOverdue, deriveDisruption, istDateOfInstant } from "@/lib/data/derive";
import { loadStaticRoadData } from "@/lib/data/static-load";
import type { ContractorDossier, DisruptionStats, Meta, Project } from "@/lib/data/types";
import { WARD_GRADE_RULE, wardGrade } from "@/lib/data/ward-grade";
import type { WardGradeResult, WardLetterGrade } from "@/lib/data/ward-grade";
import { slugToWard, wardToSlug } from "@/lib/data/ward-slug";
import { formatTimestampIST } from "@/lib/format";

const SITE_URL = "https://mumbairoadsmonitor.vercel.app";
const LATE_PROJECT_LIMIT = 20;

export const dynamicParams = false;

interface WardPageProps {
  params: {
    slug: string;
  };
}

interface LateProject extends Project {
  overdueDays: number;
}

interface WardReportContext {
  ward: string;
  zoneLabel: string;
  meta: Meta;
  stats: DisruptionStats;
  onHoldCount: number;
  grade: WardGradeResult;
  lateProjects: LateProject[];
  contractors: ContractorDossier[];
}

const gradeTone: Record<WardLetterGrade, string> = {
  A: "border-accent-green/50 bg-accent-green/10 text-accent-green",
  B: "border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan",
  C: "border-accent-yellow/50 bg-accent-yellow/10 text-accent-yellow",
  D: "border-accent-orange/50 bg-accent-orange/10 text-accent-orange",
  F: "border-accent-red/50 bg-accent-red/10 text-accent-red",
};

export function generateStaticParams() {
  const { projects } = loadStaticRoadData();

  return getReportableWards(projects).map((ward) => ({
    slug: wardToSlug(ward),
  }));
}

export function generateMetadata({ params }: WardPageProps): Metadata {
  const context = getWardReportContext(params.slug);
  const title = `Ward ${context.ward} road report - Mumbai Roads Monitor`;
  const description = `Ward ${context.ward}: ${context.stats.overdue_count} overdue, ${context.stats.awaiting_closeout_count} awaiting closeout, ${context.stats.neglected_count} not started, ${context.stats.active_count} active, ${context.stats.completed_count} completed projects as of ${formatTimestampIST(context.meta.scrapedAt)}.`;
  const url = `${SITE_URL}/ward/${wardToSlug(context.ward)}`;

  return {
    title,
    description,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default function WardReportPage({ params }: WardPageProps) {
  const context = getWardReportContext(params.slug);
  const visibleLateProjects = context.lateProjects.slice(0, LATE_PROJECT_LIMIT);
  const hiddenLateProjects = context.lateProjects.length - visibleLateProjects.length;

  return (
    <main className="min-h-[100dvh] bg-background text-text-primary">
      <header className="border-b-2 border-border bg-surface px-5 py-5 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <Link
              href="/"
              className="text-xs font-semibold uppercase tracking-[0.16em] text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              Mumbai Roads Monitor
            </Link>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-4xl font-extrabold leading-none tracking-tight md:text-5xl">Ward {context.ward}</h1>
              <span className="text-sm font-semibold uppercase tracking-[0.12em] text-text-muted">{context.zoneLabel}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="border border-border bg-paper px-3 py-2 text-sm text-text-muted shadow-ledger">
              as of <span className="text-text-secondary">{formatTimestampIST(context.meta.scrapedAt)}</span>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-8">
        <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
          <GradePanel grade={context.grade} />
          <StatsGrid
            cells={[
              {
                label: "Total projects",
                value: context.stats.total_projects.toLocaleString("en-IN"),
              },
              {
                label: "Overdue",
                value: context.stats.overdue_count.toLocaleString("en-IN"),
                tone: "text-accent-red",
              },
              {
                label: "Awaiting closeout",
                value: context.stats.awaiting_closeout_count.toLocaleString("en-IN"),
                tone: "text-accent-blue",
              },
              {
                label: "Not Started",
                value: context.stats.neglected_count.toLocaleString("en-IN"),
                tone: "text-accent-orange",
              },
              {
                label: "Active",
                value: context.stats.active_count.toLocaleString("en-IN"),
                tone: "text-accent-green",
              },
              {
                label: "On Hold",
                value: context.onHoldCount.toLocaleString("en-IN"),
                tone: "text-accent-yellow",
              },
              {
                label: "Completed",
                value: context.stats.completed_count.toLocaleString("en-IN"),
                tone: "text-accent-cyan",
              },
              {
                label: "Disrupted km",
                value: context.stats.total_disrupted_km.toFixed(1),
              },
            ]}
          />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.8fr)]">
          <LateProjectsTable lateProjects={visibleLateProjects} hiddenCount={hiddenLateProjects} />
          <ContractorList contractors={context.contractors.slice(0, 5)} />
        </section>

        <footer className="mt-8 space-y-4 border-t-2 border-border pt-5">
          <DataProvenance meta={context.meta} className="border border-border bg-surface shadow-ledger" />
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary">
              Back to Mumbai Roads Monitor
            </Link>
            <Link href="/monsoon" className="inline-flex min-h-11 items-center text-sm font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary">
              Monsoon deadline report
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

function GradePanel({ grade }: { grade: WardGradeResult }) {
  const scorePercent = `${(grade.score * 100).toFixed(1)}%`;

  return (
    <section className="border border-border bg-surface-elevated p-5 shadow-ledger">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">Ward Grade</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary">{WARD_GRADE_RULE}</p>
        </div>
        {grade.grade ? (
          <div className={`min-w-28 border px-5 py-4 text-center shadow-ledger ${gradeTone[grade.grade]}`}>
            <div className="font-mono text-5xl font-semibold leading-none">{grade.grade}</div>
            <div className="mt-2 text-xs font-semibold uppercase tracking-[0.12em]">score {scorePercent}</div>
          </div>
        ) : (
          <div className="min-w-48 border border-border bg-surface px-5 py-4 text-center text-sm font-semibold text-text-secondary shadow-ledger">
            Not enough data
          </div>
        )}
      </div>
    </section>
  );
}

function LateProjectsTable({ lateProjects, hiddenCount }: { lateProjects: LateProject[]; hiddenCount: number }) {
  return (
    <section className="border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Late projects</h2>
      </div>
      {lateProjects.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border bg-paper text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Road</th>
                <th className="px-4 py-3 font-medium">Contractor</th>
                <th className="px-4 py-3 text-right font-medium">Days late</th>
                <th className="px-4 py-3 font-medium">Expected end</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lateProjects.map((project) => (
                <tr key={project.id} className="align-top">
                  <td className="max-w-72 px-4 py-3 font-medium text-text-primary">{project.roadName}</td>
                  <td className="max-w-64 px-4 py-3 text-text-secondary">{project.contractor}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-accent-red">{project.overdueDays}</td>
                  <td className="px-4 py-3 text-text-secondary">{formatDate(project.endDate)}</td>
                </tr>
              ))}
              {hiddenCount > 0 && (
                <tr>
                  <td className="px-4 py-3 text-text-muted" colSpan={4}>
                    +{hiddenCount.toLocaleString("en-IN")} more late projects
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-5 text-sm text-text-muted">No overdue projects in this ward.</div>
      )}
    </section>
  );
}

function ContractorList({ contractors }: { contractors: ContractorDossier[] }) {
  return (
    <section className="border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Contractors in this ward</h2>
      </div>
      {contractors.length > 0 ? (
        <ol className="divide-y divide-border">
          {contractors.map((contractor) => (
            <li key={contractor.name} className="p-4">
              <div className="font-medium leading-5">{contractor.name}</div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <Metric label="Efficiency" value={`${contractor.efficiency_score}%`} />
                <Metric
                  label="Overdue"
                  value={contractor.overdue_projects.toLocaleString("en-IN")}
                  tone={contractor.overdue_projects > 0 ? "text-accent-red" : "text-accent-green"}
                />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="p-5 text-sm text-text-muted">No contractor data for this ward.</div>
      )}
    </section>
  );
}

function Metric({ label, value, tone = "text-text-primary" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">{label}</div>
      <div className={`mt-1 font-mono text-lg font-semibold ${tone}`}>{value}</div>
    </div>
  );
}

function getWardReportContext(slug: string): WardReportContext {
  const { projects, meta } = loadStaticRoadData();
  const wards = getReportableWards(projects);
  const ward = slugToWard(slug, wards);
  if (!ward) notFound();

  const currentTodayIST = istDateOfInstant(meta.scrapedAt);
  const wardProjects = projects.filter((project) => project.ward === ward && project.status !== "Deleted");
  const stats = computeStats(wardProjects, currentTodayIST);
  const onHoldCount = wardProjects.filter(
    (project) => deriveDisruption(project, currentTodayIST) === "on_hold"
  ).length;
  const lateProjects = wardProjects
    .filter((project) => deriveDisruption(project, currentTodayIST) === "overdue")
    .map((project) => ({
      ...project,
      overdueDays: daysOverdue(project, currentTodayIST),
    }))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.roadName.localeCompare(b.roadName));
  const contractors = computeDossiers(wardProjects, [], currentTodayIST).sort(
    (a, b) =>
      b.overdue_projects - a.overdue_projects ||
      a.efficiency_score - b.efficiency_score ||
      b.total_projects - a.total_projects ||
      a.name.localeCompare(b.name)
  );

  return {
    ward,
    zoneLabel: formatZoneLabel(wardProjects),
    meta,
    stats,
    onHoldCount,
    grade: wardGrade(stats),
    lateProjects,
    contractors,
  };
}

function getReportableWards(projects: readonly Project[]): string[] {
  return Array.from(
    new Set(projects.filter((project) => project.status !== "Deleted" && project.ward).map((project) => project.ward!))
  ).sort();
}

function formatZoneLabel(projects: readonly Project[]): string {
  const zones = Array.from(new Set(projects.map((project) => project.zone).filter(Boolean))).sort();
  if (zones.length === 0) return "Zone unavailable";
  if (zones.length === 1) return `${zones[0]} zone`;
  return `${zones.join(", ")} zones`;
}
