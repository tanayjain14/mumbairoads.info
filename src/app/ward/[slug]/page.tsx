import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DataProvenance from "@/components/DataProvenance";
import ThemeToggle from "@/components/ThemeToggle";
import { DateText, StatsGrid } from "@/components/report/ReportPrimitives";
import { computeDossiers, computeStats } from "@/lib/data/aggregate";
import { DAYS_OVERDUE_CAVEAT, daysOverdue, deriveDisruption, istDateOfInstant } from "@/lib/data/derive";
import { loadStaticRoadData } from "@/lib/data/static-load";
import type { ContractorDossier, DisruptionStats, Meta, Project } from "@/lib/data/types";
import { slugToWard, wardToSlug } from "@/lib/data/ward-slug";
import { formatTimestampIST } from "@/lib/format";

const SITE_URL = "https://mumbairoadsmonitor.vercel.app";
const LATE_PROJECT_LIMIT = 20;

export const dynamicParams = false;

interface WardPageProps {
  params: Promise<{
    slug: string;
  }>;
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
  lateProjects: LateProject[];
  contractors: ContractorDossier[];
}

export function generateStaticParams() {
  const { projects } = loadStaticRoadData();

  return getReportableWards(projects).map((ward) => ({
    slug: wardToSlug(ward),
  }));
}

export async function generateMetadata({ params }: WardPageProps): Promise<Metadata> {
  const { slug } = await params;
  const context = getWardReportContext(slug);
  const title = `Ward ${context.ward} road report - Mumbai Roads Monitor`;
  const description = `Ward ${context.ward}: ${context.stats.overdue_count} overdue, ${context.stats.awaiting_closeout_count} awaiting closeout, ${context.stats.neglected_count} Not Started, ${context.stats.active_count} active, ${context.stats.completed_count} completed road projects as of ${formatTimestampIST(context.meta.scrapedAt)}.`;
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

export default async function WardReportPage({ params }: WardPageProps) {
  const { slug } = await params;
  const context = getWardReportContext(slug);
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
        <section>
          <StatsGrid
            cells={[
              {
                label: "Total road projects",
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

        <section className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.8fr)]">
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

function LateProjectsTable({ lateProjects, hiddenCount }: { lateProjects: LateProject[]; hiddenCount: number }) {
  return (
    <section className="min-w-0 border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Overdue projects</h2>
        <p className="mt-2 text-xs leading-5 text-text-muted">{DAYS_OVERDUE_CAVEAT}</p>
      </div>
      {lateProjects.length > 0 ? (
        <div className="wide-table-scroll overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border bg-paper text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Road</th>
                <th className="px-4 py-3 font-medium">Contractor</th>
                <th className="px-4 py-3 text-right font-medium">Days overdue</th>
                <th className="px-4 py-3 font-medium">Expected end</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lateProjects.map((project) => (
                <tr key={project.id} className="align-top">
                  <td className="max-w-72 px-4 py-3 font-medium text-text-primary">{project.roadName}</td>
                  <td className="max-w-64 px-4 py-3 text-text-secondary">{project.contractor}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-accent-red">{project.overdueDays}</td>
                  <td className="px-4 py-3 text-text-secondary">
                    <DateText date={project.endDate} />
                  </td>
                </tr>
              ))}
              {hiddenCount > 0 && (
                <tr>
                  <td className="px-4 py-3 text-text-muted" colSpan={4}>
                    +{hiddenCount.toLocaleString("en-IN")} more overdue projects
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-5 text-sm text-text-muted">No overdue road projects in this ward.</div>
      )}
    </section>
  );
}

function ContractorList({ contractors }: { contractors: ContractorDossier[] }) {
  return (
    <section className="min-w-0 border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Contractors in this ward</h2>
      </div>
      {contractors.length > 0 ? (
        <ol className="divide-y divide-border">
          {contractors.map((contractor) => (
            <li key={contractor.name} className="p-4">
              <div className="font-medium leading-5">{contractor.name}</div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <Metric
                  label="Currently overdue"
                  value={formatOverdueShare(contractor.overdue_share)}
                  tone={overdueShareTone(contractor.overdue_share)}
                />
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
      compareOverdueShare(a.overdue_share, b.overdue_share) ||
      b.total_projects - a.total_projects ||
      a.name.localeCompare(b.name)
  );

  return {
    ward,
    zoneLabel: formatZoneLabel(wardProjects),
    meta,
    stats,
    onHoldCount,
    lateProjects,
    contractors,
  };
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

function compareOverdueShare(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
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
