import type { Metadata } from "next";
import Link from "next/link";
import DataProvenance from "@/components/DataProvenance";
import ThemeToggle from "@/components/ThemeToggle";
import { StatsGrid, formatDate } from "@/components/report/ReportPrimitives";
import RoadsTableClient from "./RoadsTableClient";
import {
  DAYS_OVERDUE_CAVEAT,
  daysOverdue,
  hasBmcCompletionEvidence,
  istDateOfInstant,
  missedMonsoonDeadline,
  monsoonDeadline,
} from "@/lib/data/derive";
import { loadStaticRoadData } from "@/lib/data/static-load";
import type { Meta, Project } from "@/lib/data/types";
import { formatListedKm, formatTimestampIST } from "@/lib/format";
import { SITE_PREVIEW_IMAGE, SITE_URL } from "@/lib/site";

const CONTRACTOR_LIMIT = 10;

export const dynamic = "force-static";

interface MonsoonProject extends Project {
  overdueDays: number;
}

interface ContractorDeadlineRow {
  name: string;
  count: number;
  totalKm: number;
  missingLengths: number;
  avgDaysOverdue: number;
}

interface MonsoonReportContext {
  meta: Meta;
  hasMonsoonArrived: boolean;
  headline: string;
  summary: string;
  roads: MonsoonProject[];
  contractors: ContractorDeadlineRow[];
  listedLength: string;
  undated: number;
  wardsAffected: number;
}

export function generateMetadata(): Metadata {
  const context = getMonsoonReportContext();
  const title = "Monsoon deadline report - Mumbai Roads Monitor";
  const currentTodayIST = istDateOfInstant(context.meta.scrapedAt);
  const deadline = monsoonDeadline(Number(currentTodayIST.slice(0, 4)));
  const deadlineLabel = formatDate(deadline);
  const count = context.roads.length.toLocaleString("en-IN");
  const timestamp = formatTimestampIST(context.meta.scrapedAt);
  const description = context.hasMonsoonArrived
    ? `${count} roads past the ${deadlineLabel} pre-monsoon deadline with no completion evidence in BMC's records, as of ${timestamp}.`
    : `${count} roads BMC lists as due before the monsoon with no completion evidence on file, as of ${timestamp}.`;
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

export default function MonsoonReportPage() {
  const context = getMonsoonReportContext();

  return (
    <main className="min-h-dvh bg-background text-text-primary">
      <header className="border-b-2 border-border bg-surface px-5 py-5 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-4xl">
            <Link
              href="/"
              className="text-xs font-semibold uppercase tracking-[0.16em] text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              Mumbai Roads Monitor
            </Link>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl md:leading-none">
              {context.headline}
            </h1>
            <p className="mt-3 max-w-3xl text-xs leading-5 text-text-muted">
              Roads whose BMC records report the final concrete (PQC) at 100%, or a past recorded PQC completion date
              with at least 95% progress or no percentage reported, are not counted. A BMC progress photo alone no longer exempts a
              road. This count reflects the dated snapshot below. It is not a historical tally of every road that missed the deadline.
            </p>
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
              label: context.hasMonsoonArrived ? "Past deadline" : "Due before monsoon",
              value: context.roads.length.toLocaleString("en-IN"),
              tone: "text-civic",
            },
            {
              label: "BMC-listed km",
              value: context.listedLength,
            },
            {
              label: "Wards listed",
              value: context.wardsAffected.toLocaleString("en-IN"),
              tone: "text-accent-red",
            },
          ]}
        />
        {context.undated > 0 && (
          <p className="mt-3 text-sm text-text-secondary">
            Outside this count: {context.undated} In Progress with no usable deadline. We cannot tell whether they were due.
          </p>
        )}
        <p className="mt-3 text-xs leading-5 text-text-muted">{DAYS_OVERDUE_CAVEAT}</p>

        <section className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <ContractorTable contractors={context.contractors.slice(0, CONTRACTOR_LIMIT)} />
          <RoadsTableClient roads={context.roads} />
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
        <h2 className="text-sm font-extrabold tracking-tight">Past-deadline roads by contractor</h2>
      </div>
      {contractors.length > 0 ? (
        <div className="wide-table-scroll overflow-x-auto">
          <table className="w-full min-w-[480px] table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[32%]" />
              <col className="w-[13%]" />
              <col className="w-[20%]" />
              <col className="w-[35%]" />
            </colgroup>
            <thead className="border-b border-border bg-paper text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Contractor</th>
                <th className="px-3 py-3 text-right font-medium">Roads</th>
                <th className="px-3 py-3 text-right font-medium">Km</th>
                <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Avg days overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {contractors.map((contractor) => (
                <tr key={contractor.name} className="align-top">
                  <td className="wrap-break-word px-3 py-3 font-medium text-text-primary">{contractor.name}</td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-civic">{contractor.count}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">
                    {formatListedKm(contractor.totalKm, contractor.count, contractor.missingLengths)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-accent-red">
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

function getMonsoonReportContext(): MonsoonReportContext {
  const { projects, meta } = loadStaticRoadData();
  const currentTodayIST = istDateOfInstant(meta.scrapedAt);
  const deadline = monsoonDeadline(Number(currentTodayIST.slice(0, 4)));
  const hasMonsoonArrived = currentTodayIST > deadline;
  const deadlineLabel = formatDate(deadline);
  const roads = projects
    .filter((project) => project.status !== "Deleted")
    .filter((project) =>
      hasMonsoonArrived
        ? missedMonsoonDeadline(project, currentTodayIST)
        : isDueBeforeMonsoon(project, deadline, currentTodayIST)
    )
    .map((project) => ({
      ...project,
      overdueDays: daysOverdue(project, currentTodayIST),
    }))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.roadName.localeCompare(b.roadName));
  const count = roads.length.toLocaleString("en-IN");
  const headline = hasMonsoonArrived
    ? `${count} roads past the pre-monsoon deadline with no completion evidence in BMC's records`
    : `${count} roads BMC lists as due before the monsoon with no completion evidence on file`;
  const summary = hasMonsoonArrived
    ? `BMC lists these In Progress roads with end dates on or before ${deadlineLabel}, and BMC's records do not yet show completion evidence.`
    : `The ${deadlineLabel} deadline has not passed in the scraped data yet; this page shows roads BMC lists as In Progress and due before the monsoon, excluding roads whose records already show completion.`;

  const contractors = getContractorPerformance(roads);
  const totalKm = contractors.reduce((sum, row) => sum + row.totalKm, 0);
  const missing = contractors.reduce((sum, row) => sum + row.missingLengths, 0);
  return {
    meta,
    hasMonsoonArrived,
    headline,
    summary,
    roads,
    contractors,
    listedLength: formatListedKm(totalKm, roads.length, missing),
    undated: projects.filter((project) => project.status === "In Progress" && !project.endDate).length,
    wardsAffected: new Set(roads.map((road) => road.ward).filter(Boolean)).size,
  };
}

function isDueBeforeMonsoon(
  project: Pick<Project, "status" | "endDate" | "imagePath" | "timeline">,
  deadline: string,
  currentTodayIST: string,
): boolean {
  return (
    project.status === "In Progress" &&
    !hasBmcCompletionEvidence(project, currentTodayIST) &&
    project.endDate !== null &&
    project.endDate <= deadline
  );
}

function getContractorPerformance(roads: readonly MonsoonProject[]): ContractorDeadlineRow[] {
  const rows = new Map<string, { totalM: number; missingLengths: number; totalDaysOverdue: number; count: number }>();

  for (const road of roads) {
    const current = rows.get(road.contractor) ?? { totalM: 0, missingLengths: 0, totalDaysOverdue: 0, count: 0 };
    current.count += 1;
    if (road.lengthM === null) current.missingLengths++;
    else current.totalM += road.lengthM;
    current.totalDaysOverdue += road.overdueDays;
    rows.set(road.contractor, current);
  }

  return Array.from(rows.entries())
    .map(([name, row]) => ({
      name,
      count: row.count,
      totalKm: row.totalM / 1000,
      missingLengths: row.missingLengths,
      avgDaysOverdue: Math.round(row.totalDaysOverdue / row.count),
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.totalKm - a.totalKm ||
        b.avgDaysOverdue - a.avgDaysOverdue ||
        a.name.localeCompare(b.name)
    );
}
