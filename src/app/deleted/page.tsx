import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import { DateText, StatsGrid, formatDate } from "@/components/report/ReportPrimitives";
import { isNotStartedPastDeadline } from "@/lib/data/derive";
import { deletedRoads, type DeletedRoad } from "@/lib/data/ledger";
import { loadStaticLedger } from "@/lib/data/static-load";
import { wardToSlug } from "@/lib/data/ward-slug";
import { formatTimestampIST } from "@/lib/format";
import { SITE_PREVIEW_IMAGE, SITE_URL } from "@/lib/site";


export const dynamic = "force-static";

export function generateMetadata(): Metadata {
  const { roads, startedOn } = getDeletedContext();
  const title = "Roads BMC deleted - Mumbai Roads Monitor";
  const description = `${roads.length} road projects BMC has deleted from its dashboard since ${formatDate(
    startedOn
  )}, kept on record as they stood before deletion.`;
  const url = `${SITE_URL}/deleted`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, type: "website", url, images: [SITE_PREVIEW_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SITE_PREVIEW_IMAGE.url] },
  };
}

export default function DeletedRoadsPage() {
  const { roads, startedOn, updatedAt, restoredCount } = getDeletedContext();
  const workStarted = roads.filter((road) => road.before.status === "In Progress").length;
  const lateAtDeletion = roads.filter(
    (road) => road.disruptionBefore === "overdue" || isNotStartedPastDeadline(road.before, road.deletedOn)
  ).length;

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
              Roads BMC deleted
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-text-secondary">
              When BMC marks a road project Deleted, it disappears from BMC&apos;s dashboard and from every count on
              this site. We keep a daily history of BMC&apos;s records, so each deletion since{" "}
              <DateText date={startedOn} /> is listed here as the record stood the day before. BMC gives no reason for
              deletions.
            </p>
            <p className="mt-3 max-w-3xl text-xs leading-5 text-text-muted">
              Deleted is not always final: {restoredCount} roads BMC deleted later reappeared, usually as Completed, and
              are back on the map. The full history, including every status and date change, is public in{" "}
              <a href="/data/ledger.json" className="text-civic underline underline-offset-4">
                ledger.json
              </a>
              .
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="border border-border bg-paper px-3 py-2 text-sm text-text-muted shadow-ledger">
              as of <span className="text-text-secondary">{formatTimestampIST(updatedAt)}</span>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-6 md:px-8 md:py-8">
        <StatsGrid
          cells={[
            { label: "Deleted since tracking began", value: roads.length.toLocaleString("en-IN"), tone: "text-civic" },
            { label: "Work had started", value: workStarted.toLocaleString("en-IN") },
            { label: "Past deadline when deleted", value: lateAtDeletion.toLocaleString("en-IN"), tone: "text-accent-red" },
          ]}
        />

        <section className="mt-6 min-w-0 border border-border bg-surface-elevated shadow-ledger">
          <div className="border-b border-border bg-surface p-4">
            <h2 className="text-sm font-extrabold tracking-tight">Deleted roads, most recent first</h2>
          </div>
          {roads.length > 0 ? (
            <div className="wide-table-scroll overflow-x-auto">
              <table className="w-full min-w-[760px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[30%]" />
                  <col className="w-[8%]" />
                  <col className="w-[22%]" />
                  <col className="w-[18%]" />
                  <col className="w-[11%]" />
                  <col className="w-[11%]" />
                </colgroup>
                <thead className="border-b border-border bg-paper text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
                  <tr>
                    <th className="px-3 py-3 font-medium">Road</th>
                    <th className="px-3 py-3 font-medium">Ward</th>
                    <th className="px-3 py-3 font-medium">Contractor</th>
                    <th className="px-3 py-3 font-medium">Before deletion</th>
                    <th className="px-3 py-3 font-medium">BMC deadline</th>
                    <th className="px-3 py-3 font-medium">Deleted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {roads.map((road) => (
                    <tr key={road.id} id={road.id} className="scroll-mt-4 align-top target:bg-civic/10">
                      <td className="wrap-break-word px-3 py-3 font-medium text-text-primary">{road.before.roadName}</td>
                      <td className="px-3 py-3 text-text-secondary">
                        {road.before.ward ? (
                          <Link
                            href={`/ward/${wardToSlug(road.before.ward)}`}
                            className="font-semibold text-civic underline underline-offset-4"
                          >
                            {road.before.ward}
                          </Link>
                        ) : (
                          "N/A"
                        )}
                      </td>
                      <td className="wrap-break-word px-3 py-3 text-text-secondary">{road.before.contractor}</td>
                      <td className="px-3 py-3 text-text-secondary">{describeBefore(road)}</td>
                      <td className="px-3 py-3 font-mono text-text-secondary">
                        <DateText date={road.before.endDate} />
                      </td>
                      <td className="px-3 py-3 font-mono text-text-secondary">
                        <DateText date={road.deletedOn} />
                        {road.kind === "removed" && (
                          <div className="mt-1 font-sans text-[11px] text-text-muted">Dropped from BMC&apos;s list</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5 text-sm text-text-muted">BMC has not deleted any road since tracking began.</div>
          )}
        </section>

        <p className="mt-3 text-xs leading-5 text-text-muted">
          &quot;Deleted&quot; is the first daily refresh on which BMC&apos;s record showed the deletion. Roads already
          deleted when tracking began on <DateText date={startedOn} /> have no earlier record and are not listed.
          Statuses are worked out the same way as on the map, as of the deletion date.
        </p>

        <footer className="mt-8 border-t-2 border-border pt-5">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
          >
            Back to Mumbai Roads Monitor
          </Link>
        </footer>
      </div>
    </main>
  );
}

function describeBefore(road: DeletedRoad): string {
  const progress =
    road.before.pqcPercentProgress !== null ? `, PQC ${Math.round(road.before.pqcPercentProgress)}%` : "";

  switch (road.disruptionBefore) {
    case "overdue":
      return `Overdue ${road.daysOverdueAtDeletion} days${progress}`;
    case "awaiting_closeout":
      return `Awaiting closeout${progress}`;
    case "active":
      return `In progress${progress}`;
    case "neglected":
      return isNotStartedPastDeadline(road.before, road.deletedOn) ? "Not started, deadline passed" : "Not started";
    case "completed":
      return "Completed";
    case "on_hold":
      return "On hold";
  }
}

function getDeletedContext() {
  const ledger = loadStaticLedger();
  const roads = deletedRoads(ledger);
  const restoredCount =
    ledger?.entries.filter((entry) => entry.deletions && entry.state.status !== "Deleted").length ?? 0;

  return {
    roads,
    restoredCount,
    startedOn: ledger?.startedOn ?? null,
    updatedAt: ledger?.updatedAt ?? new Date(0).toISOString(),
  };
}
