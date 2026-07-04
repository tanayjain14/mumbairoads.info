import type { Metadata } from "next";
import Link from "next/link";
import DataProvenance from "@/components/DataProvenance";
import ThemeToggle from "@/components/ThemeToggle";
import { StatsGrid, formatDate } from "@/components/report/ReportPrimitives";
import { daysOverdue, istDateOfInstant, missedMonsoonDeadline, monsoonDeadline } from "@/lib/data/derive";
import { loadStaticRoadData } from "@/lib/data/static-load";
import type { Meta, Project } from "@/lib/data/types";
import { wardToSlug } from "@/lib/data/ward-slug";
import { formatTimestampIST } from "@/lib/format";

const SITE_URL = "https://mumbairoadsmonitor.vercel.app";
const CONTRACTOR_LIMIT = 10;
const ROAD_LIMIT = 30;

export const dynamic = "force-static";

interface MonsoonProject extends Project {
  overdueDays: number;
}

interface ContractorDeadlineRow {
  name: string;
  count: number;
  totalKm: number;
  avgDaysOverdue: number;
}

interface MonsoonReportContext {
  meta: Meta;
  hasMonsoonArrived: boolean;
  headline: string;
  summary: string;
  roads: MonsoonProject[];
  contractors: ContractorDeadlineRow[];
  totalKm: number;
  wardsAffected: number;
}

export function generateMetadata(): Metadata {
  const context = getMonsoonReportContext();
  const title = "Monsoon deadline report - Mumbai Roads Monitor";
  const description = `${context.roads.length.toLocaleString("en-IN")} roads ${
    context.hasMonsoonArrived ? "missed the monsoon deadline" : "are due before the monsoon"
  } as of ${formatTimestampIST(context.meta.scrapedAt)}.`;
  const url = `${SITE_URL}/monsoon`;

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

export default function MonsoonReportPage() {
  const context = getMonsoonReportContext();
  const visibleRoads = context.roads.slice(0, ROAD_LIMIT);
  const hiddenRoads = context.roads.length - visibleRoads.length;

  return (
    <main className="min-h-[100dvh] bg-background text-text-primary">
      <header className="border-b-2 border-border bg-surface px-5 py-5 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-4xl">
            <Link
              href="/"
              className="text-xs font-semibold uppercase tracking-[0.16em] text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              Mumbai Roads Monitor
            </Link>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
              {context.headline}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-text-secondary">{context.summary}</p>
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
        <StatsGrid
          mobileColumns={1}
          valueSize="lg"
          cells={[
            {
              label: context.hasMonsoonArrived ? "Missed deadline" : "Due by deadline",
              value: context.roads.length.toLocaleString("en-IN"),
              tone: "text-civic",
            },
            {
              label: "Total km",
              value: context.totalKm.toFixed(1),
            },
            {
              label: "Wards affected",
              value: context.wardsAffected.toLocaleString("en-IN"),
              tone: "text-accent-red",
            },
          ]}
        />

        <section className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <ContractorTable contractors={context.contractors.slice(0, CONTRACTOR_LIMIT)} />
          <RoadsTable roads={visibleRoads} hiddenCount={hiddenRoads} />
        </section>

        <footer className="mt-8 space-y-4 border-t-2 border-border pt-5">
          <DataProvenance meta={context.meta} className="border border-border bg-surface shadow-ledger" />
          <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary">
            Back to Mumbai Roads Monitor
          </Link>
        </footer>
      </div>
    </main>
  );
}

function ContractorTable({ contractors }: { contractors: ContractorDeadlineRow[] }) {
  return (
    <section className="min-w-0 border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Worst contractors</h2>
      </div>
      {contractors.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[50%]" />
              <col className="w-[13%]" />
              <col className="w-[13%]" />
              <col className="w-[24%]" />
            </colgroup>
            <thead className="border-b border-border bg-paper text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Contractor</th>
                <th className="px-4 py-3 text-right font-medium">Roads</th>
                <th className="px-4 py-3 text-right font-medium">Km</th>
                <th className="px-4 py-3 text-right font-medium">Avg overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {contractors.map((contractor) => (
                <tr key={contractor.name} className="align-top">
                  <td className="break-words px-4 py-3 font-medium text-text-primary">{contractor.name}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-civic">{contractor.count}</td>
                  <td className="px-4 py-3 text-right font-mono text-text-secondary">{contractor.totalKm.toFixed(1)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-accent-red">
                    {contractor.avgDaysOverdue}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-5 text-sm text-text-muted">No roads match this monsoon deadline view.</div>
      )}
    </section>
  );
}

function RoadsTable({ roads, hiddenCount }: { roads: MonsoonProject[]; hiddenCount: number }) {
  return (
    <section className="min-w-0 border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Roads still open</h2>
      </div>
      {roads.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[34%]" />
              <col className="w-[14%]" />
              <col className="w-[32%]" />
              <col className="w-[20%]" />
            </colgroup>
            <thead className="border-b border-border bg-paper text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Road</th>
                <th className="px-4 py-3 font-medium">Ward</th>
                <th className="px-4 py-3 font-medium">Contractor</th>
                <th className="px-4 py-3 text-right font-medium">Days overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {roads.map((road) => (
                <tr key={road.id} className="align-top">
                  <td className="break-words px-4 py-3 font-medium text-text-primary">{road.roadName}</td>
                  <td className="px-4 py-3 text-text-secondary">{formatWard(road.ward)}</td>
                  <td className="break-words px-4 py-3 text-text-secondary">{road.contractor}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-accent-red">
                    {road.overdueDays}
                  </td>
                </tr>
              ))}
              {hiddenCount > 0 && (
                <tr>
                  <td className="px-4 py-3 text-text-muted" colSpan={4}>
                    +{hiddenCount.toLocaleString("en-IN")} more roads
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-5 text-sm text-text-muted">No roads match this monsoon deadline view.</div>
      )}
    </section>
  );
}

function formatWard(ward: string | null) {
  if (!ward) return <span>Unavailable</span>;

  return (
    <Link href={`/ward/${wardToSlug(ward)}`} className="font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary">
      {ward}
    </Link>
  );
}

function getMonsoonReportContext(): MonsoonReportContext {
  const { projects, meta } = loadStaticRoadData();
  const currentTodayIST = istDateOfInstant(meta.scrapedAt);
  const deadline = monsoonDeadline(Number(currentTodayIST.slice(0, 4)));
  const hasMonsoonArrived = currentTodayIST > deadline;
  const deadlineLabel = formatDate(deadline);
  const roads = projects
    .filter((project) => project.status !== "Deleted")
    .filter((project) =>
      hasMonsoonArrived ? missedMonsoonDeadline(project, currentTodayIST) : isDueBeforeMonsoon(project, deadline)
    )
    .map((project) => ({
      ...project,
      overdueDays: daysOverdue(project, currentTodayIST),
    }))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.roadName.localeCompare(b.roadName));
  const count = roads.length.toLocaleString("en-IN");
  const headline = hasMonsoonArrived
    ? `${count} roads were still under work when the monsoon arrived`
    : `${count} roads due before the monsoon are still under work`;
  const summary = hasMonsoonArrived
    ? `BMC listed these In Progress roads with end dates on or before ${deadlineLabel}, before this year's monsoon.`
    : `The ${deadlineLabel} deadline has not passed in the scraped data yet; this page shows In Progress roads due before the monsoon.`;

  return {
    meta,
    hasMonsoonArrived,
    headline,
    summary,
    roads,
    contractors: getWorstContractors(roads),
    totalKm: sumKm(roads),
    wardsAffected: new Set(roads.map((road) => road.ward).filter(Boolean)).size,
  };
}

function isDueBeforeMonsoon(project: Pick<Project, "status" | "endDate">, deadline: string): boolean {
  return project.status === "In Progress" && project.endDate !== null && project.endDate <= deadline;
}

function getWorstContractors(roads: readonly MonsoonProject[]): ContractorDeadlineRow[] {
  const rows = new Map<string, { totalM: number; totalDaysOverdue: number; count: number }>();

  for (const road of roads) {
    const current = rows.get(road.contractor) ?? { totalM: 0, totalDaysOverdue: 0, count: 0 };
    current.count += 1;
    current.totalM += road.lengthM ?? 0;
    current.totalDaysOverdue += road.overdueDays;
    rows.set(road.contractor, current);
  }

  return Array.from(rows.entries())
    .map(([name, row]) => ({
      name,
      count: row.count,
      totalKm: row.totalM / 1000,
      avgDaysOverdue: row.count > 0 ? Math.round(row.totalDaysOverdue / row.count) : 0,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.totalKm - a.totalKm ||
        b.avgDaysOverdue - a.avgDaysOverdue ||
        a.name.localeCompare(b.name)
    );
}

function sumKm(projects: readonly Project[]): number {
  return projects.reduce((sum, project) => sum + (project.lengthM ?? 0), 0) / 1000;
}
