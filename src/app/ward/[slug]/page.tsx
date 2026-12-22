import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DataProvenance from "@/components/DataProvenance";
import { DateText, ReportCard, ReportFooter, ReportHeading, ReportPage, StatsGrid } from "@/components/report/ReportPrimitives";
import { compareOverdueShare, computeDossiers, computeStats } from "@/lib/data/aggregate";
import { DAYS_OVERDUE_CAVEAT, daysOverdue, deriveDisruption, istDateOfInstant } from "@/lib/data/derive";
import { loadStaticRoadData } from "@/lib/data/static-load";
import type { ContractorDossier, DisruptionStats, Meta, Project } from "@/lib/data/types";
import { slugToWard, wardToSlug } from "@/lib/data/ward-slug";
import { formatCoverage, formatDisruptedKm, formatTimestampIST } from "@/lib/format";
import { formatOverdueShare, overdueShareTone } from "@/lib/overdue-share";
import { SITE_PREVIEW_IMAGE, SITE_URL } from "@/lib/site";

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
      images: [SITE_PREVIEW_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [SITE_PREVIEW_IMAGE.url],
    },
  };
}

export default async function WardReportPage({ params }: WardPageProps) {
  const { slug } = await params;
  const context = getWardReportContext(slug);
  const visibleLateProjects = context.lateProjects.slice(0, LATE_PROJECT_LIMIT);
  const hiddenLateProjects = context.lateProjects.length - visibleLateProjects.length;

  return (
    <ReportPage path={`/ward/${slug}`}>
      <ReportHeading title={`Ward ${context.ward}`} asOf={context.meta.scrapedAt}>
        <p className="mt-2 text-[15px] text-text-muted">{context.zoneLabel}</p>
      </ReportHeading>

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
            value: context.stats.on_hold_count.toLocaleString("en-IN"),
            tone: "text-accent-yellow",
          },
          {
            label: "Completed",
            value: context.stats.completed_count.toLocaleString("en-IN"),
            tone: "text-accent-cyan",
          },
          {
            label: "Disrupted km",
            value: formatDisruptedKm(context.stats),
          },
        ]}
      />
      <p className="mt-3 text-sm leading-6 text-text-secondary">{formatCoverage(context.stats)}</p>

      <div className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.8fr)]">
        <LateProjectsTable lateProjects={visibleLateProjects} hiddenCount={hiddenLateProjects} />
        <ContractorList contractors={context.contractors.slice(0, 5)} />
      </div>

      <div className="mt-4">
        <DataProvenance meta={context.meta} className="card overflow-hidden" />
      </div>
      <ReportFooter>
        <Link href="/monsoon" className="btn">
          Monsoon deadline report
        </Link>
      </ReportFooter>
    </ReportPage>
  );
}

function LateProjectsTable({ lateProjects, hiddenCount }: { lateProjects: LateProject[]; hiddenCount: number }) {
  return (
    <ReportCard title="Overdue projects" note={DAYS_OVERDUE_CAVEAT}>
      {lateProjects.length > 0 ? (
        <div className="wide-table-scroll overflow-x-auto">
          <table className="data-table min-w-[620px]">
            <thead>
              <tr>
                <th>Road</th>
                <th>Contractor</th>
                <th className="text-right">Days overdue</th>
                <th className="pl-8">Expected end</th>
              </tr>
            </thead>
            <tbody>
              {lateProjects.map((project) => (
                <tr key={project.id}>
                  <td className="max-w-72 font-medium">{project.roadName}</td>
                  <td className="max-w-64 text-text-secondary">{project.contractor}</td>
                  <td className="text-right font-semibold text-accent-red">{project.overdueDays}</td>
                  <td className="whitespace-nowrap pl-8 text-text-secondary">
                    <DateText date={project.endDate} />
                  </td>
                </tr>
              ))}
              {hiddenCount > 0 && (
                <tr>
                  <td className="text-text-muted" colSpan={4}>
                    +{hiddenCount.toLocaleString("en-IN")} more overdue projects
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 pb-5 text-sm text-text-muted">No overdue road projects in this ward.</p>
      )}
    </ReportCard>
  );
}

function ContractorList({ contractors }: { contractors: ContractorDossier[] }) {
  return (
    <ReportCard title="Contractors in this ward">
      {contractors.length > 0 ? (
        <ol>
          {contractors.map((contractor) => (
            <li key={contractor.name} className="border-t border-border-muted px-5 py-3.5">
              <div className="text-[13px] font-medium leading-5">{contractor.name}</div>
              <div className="mt-2 grid grid-cols-2 gap-3">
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
        <p className="px-5 pb-5 text-sm text-text-muted">No contractor data for this ward.</p>
      )}
    </ReportCard>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div>
      <div className="text-xs text-text-muted">{label}</div>
      <div className={`mt-0.5 text-lg font-[550] leading-6 tracking-tight ${tone}`}>{value}</div>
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
  const lateProjects = wardProjects
    .filter((project) => deriveDisruption(project, currentTodayIST) === "overdue")
    .map((project) => ({
      ...project,
      overdueDays: daysOverdue(project, currentTodayIST),
    }))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.roadName.localeCompare(b.roadName));
  const contractors = computeDossiers(wardProjects, currentTodayIST).sort(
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
