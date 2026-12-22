import type { Metadata } from "next";
import Link from "next/link";
import {
  DateText,
  ReportCard,
  ReportFooter,
  ReportHeading,
  ReportPage,
  StatsGrid,
  formatDate,
} from "@/components/report/ReportPrimitives";
import { isNotStartedPastDeadline } from "@/lib/data/derive";
import { deletedRoads, type DeletedRoad } from "@/lib/data/ledger";
import { loadStaticLedger } from "@/lib/data/static-load";
import { wardToSlug } from "@/lib/data/ward-slug";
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
    <ReportPage path="/deleted">
      <ReportHeading title="Roads BMC deleted" asOf={updatedAt}>
        <p className="mt-4 max-w-3xl text-[15px] leading-6 text-text-secondary">
          When BMC marks a road project Deleted, it disappears from BMC&apos;s dashboard and from every count on
          this site. We keep a daily history of BMC&apos;s records, so each deletion since{" "}
          <DateText date={startedOn} /> is listed here as the record stood the day before. BMC gives no reason for
          deletions.
        </p>
        <p className="mt-3 max-w-3xl text-xs leading-5 text-text-muted">
          Deleted is not always final: {restoredCount} roads BMC deleted later reappeared, usually as Completed, and
          are back on the map. The full history, including every status and date change, is public in{" "}
          <a href="/data/ledger.json" className="link">
            ledger.json
          </a>
          .
        </p>
      </ReportHeading>

      <StatsGrid
        cells={[
          { label: "Deleted since tracking began", value: roads.length.toLocaleString("en-IN") },
          { label: "Work had started", value: workStarted.toLocaleString("en-IN") },
          { label: "Past deadline when deleted", value: lateAtDeletion.toLocaleString("en-IN"), tone: "text-accent-red" },
        ]}
      />

      <div className="mt-6 grid">
        <ReportCard title="Deleted roads, most recent first">
          {roads.length > 0 ? (
            <div className="wide-table-scroll overflow-x-auto">
              <table className="data-table min-w-[760px] table-fixed">
                <colgroup>
                  <col className="w-[30%]" />
                  <col className="w-[7%]" />
                  <col className="w-[22%]" />
                  <col className="w-[17%]" />
                  <col className="w-[12%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Road</th>
                    <th>Ward</th>
                    <th>Contractor</th>
                    <th>Before deletion</th>
                    <th>BMC deadline</th>
                    <th>Deleted</th>
                  </tr>
                </thead>
                <tbody>
                  {roads.map((road) => (
                    <tr key={road.id} id={road.id} className="scroll-mt-4 target:bg-accent-yellow/10">
                      <td className="font-medium">{road.before.roadName}</td>
                      <td className="text-text-secondary">
                        {road.before.ward ? (
                          <Link href={`/ward/${wardToSlug(road.before.ward)}`} className="link">
                            {road.before.ward}
                          </Link>
                        ) : (
                          "N/A"
                        )}
                      </td>
                      <td className="text-text-secondary">{road.before.contractor}</td>
                      <td className="text-text-secondary">{describeBefore(road)}</td>
                      <td className="text-text-secondary">
                        <DateText date={road.before.endDate} />
                      </td>
                      <td className="text-text-secondary">
                        <DateText date={road.deletedOn} />
                        {road.kind === "removed" && (
                          <div className="mt-1 text-[11px] text-text-muted">Dropped from BMC&apos;s list</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 pb-5 text-sm text-text-muted">BMC has not deleted any road since tracking began.</p>
          )}
        </ReportCard>
      </div>

      <p className="mt-3 max-w-3xl text-xs leading-5 text-text-muted">
        &quot;Deleted&quot; is the first daily refresh on which BMC&apos;s record showed the deletion. Roads already
        deleted when tracking began on <DateText date={startedOn} /> have no earlier record and are not listed.
        Statuses are worked out the same way as on the map, as of the deletion date.
      </p>

      <ReportFooter />
    </ReportPage>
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
