"use client";

import { isTimestampStale, useFeedTime } from "./useFeedTime";
import { parseIstClosingTimestamp } from "@/lib/data/mahatenders-date";
import type { ActiveTender } from "@/lib/data/types";
import { formatCurrency, formatDateIST } from "@/lib/format";

// mahatenders detail links are session-bound; this public page lists MCGM's tenders by organisation.
const MAHATENDERS_ORG_URL = "https://mahatenders.gov.in/nicgep/app?page=FrontEndTendersByOrganisation&service=page";

interface TenderPanelProps {
  tenders: ActiveTender[];
  /** Null when the tender file could not be loaded (the scraper fails independently, D-5). */
  scrapedAt?: string | null;
}

interface TenderItem {
  tender: ActiveTender;
  status: TenderClosingStatus;
  closingMs: number | null;
}

export default function TenderPanel({ tenders, scrapedAt = null }: TenderPanelProps) {
  const nowMs = useFeedTime();
  if (nowMs === null) return null;
  const current = !isTimestampStale(scrapedAt, nowMs);
  const items: TenderItem[] = tenders.map((tender) => {
    const closingMs = parseIstClosingTimestamp(tender.closingDate);
    return { tender, closingMs, status: activeTenderClosingStatus(closingMs, nowMs) };
  });
  const unknownDeadline = current && items.some((item) => item.status === "unknown");
  const open = current ? items.filter((item) => item.status !== "closed") : [];
  const archived = current ? items.filter((item) => item.status === "closed") : items;
  const nextClosing = open
    .filter((item) => item.closingMs !== null)
    .sort((a, b) => a.closingMs! - b.closingMs!)[0];
  const scrapedAtLabel = formatDateIST(scrapedAt);

  return (
    <section className="flex h-full flex-col" aria-labelledby="open-tenders-heading">
      <TenderSummary
        openCount={current && !unknownDeadline ? open.length : null}
        unknownDeadline={unknownDeadline}
        openValue={open.reduce((sum, item) => sum + (item.tender.estValueRupees ?? 0), 0)}
        nextClose={nextClosing?.tender.closingDate ?? null}
        scrapedAtLabel={scrapedAtLabel}
      />

      <div className="flex-1 overflow-y-auto bg-paper p-3">
        {current && open.length === 0 && (
          <p className="border border-dashed border-border bg-surface px-4 py-8 text-center text-sm font-semibold shadow-ledger">
            No open BMC Roads &amp; Traffic tenders as of {scrapedAtLabel}.
          </p>
        )}
        {open.length > 0 && (
          <div className="space-y-3" role="list">
            {open.map(({ tender, status }) => (
              <TenderCard key={tender.tenderId} tender={tender} status={status} />
            ))}
          </div>
        )}

        {archived.length > 0 && (
          <details className="not-first:mt-3 border border-border bg-surface shadow-ledger">
            <summary className="cursor-pointer px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
              {current ? "Closed since last check" : "Saved notices"} ({archived.length})
            </summary>
            <div className="space-y-3 p-3" role="list">
              {archived.map(({ tender, status }) => (
                <TenderCard key={tender.tenderId} tender={tender} status={status} />
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

function TenderCard({ tender, status }: { tender: ActiveTender; status: TenderClosingStatus }) {
  return (
    <article
      role="listitem"
      className={`border border-border bg-surface-elevated p-3 shadow-ledger ${
        status === "closed" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold leading-snug text-text-primary">
            {tender.title}
          </div>
          {tender.workDescription !== tender.title && (
            <p className="mt-1 text-xs leading-5 text-text-secondary">
              {tender.workDescription}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-sm font-semibold text-accent-green">
            {tender.estValueRupees === null ? "-" : formatCurrency(tender.estValueRupees)}
          </div>
          <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">
            Listed value
          </div>
        </div>
      </div>

      <div className="mt-3 grid gap-2 border-t border-border-muted pt-3 text-xs text-text-muted">
        <div className="grid grid-cols-[6rem_1fr] gap-2">
          <span className="font-semibold uppercase tracking-[0.12em]">Closing</span>
          <span className="flex flex-wrap items-center gap-2 font-semibold text-text-secondary">
            {formatClosingDate(tender.closingDate)}
            {status === "unknown" && <span className="text-accent-orange">Deadline unknown</span>}
            {status === "closed" && (
              <span className="border border-border-muted bg-paper px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-text-muted">
                Closed
              </span>
            )}
          </span>
        </div>
        <TenderMeta label="Department" value={departmentLabel(tender.orgChain)} />
        {tender.wardHint && <TenderMeta label="Ward hint" value={tender.wardHint} />}
        {tender.category && <TenderMeta label="Category" value={tender.category} />}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">
        <span className="max-w-full wrap-break-word border border-border-muted bg-paper px-2 py-1">{tender.refNo}</span>
        <span className="border border-border-muted bg-paper px-2 py-1">{tender.tenderId}</span>
        <a
          href={MAHATENDERS_ORG_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open "Municipal Corporation of Greater Mumbai", then find Tender ID ${tender.tenderId}`}
          className="normal-case tracking-normal text-civic underline underline-offset-4"
        >
          Source on mahatenders
        </a>
      </div>
    </article>
  );
}

function TenderSummary({
  openCount,
  unknownDeadline,
  openValue,
  nextClose,
  scrapedAtLabel,
}: {
  openCount: number | null;
  unknownDeadline: boolean;
  openValue: number;
  nextClose: string | null;
  scrapedAtLabel: string | null;
}) {
  return (
    <div className="border-b border-border bg-surface px-3 py-3">
      <div className="flex items-start justify-between gap-3 border border-border bg-surface-elevated p-3 shadow-ledger">
        <div className="min-w-0">
          <h2 id="open-tenders-heading" className="text-sm font-extrabold uppercase tracking-[0.12em] text-text-secondary">
            {openCount === null ? "BMC road tenders" : "Open tenders"}
          </h2>
          <div className="mt-1 text-xs leading-5 text-text-muted">
            BMC Roads &amp; Traffic Department only. Excludes ward-office works.
          </div>
          {openCount === null ? (
            <div className="mt-2 text-sm leading-5">
              <p className="font-semibold text-accent-orange">
                {unknownDeadline
                  ? `The ${scrapedAtLabel} list has an unclear deadline. We can’t confirm the open count.`
                  : scrapedAtLabel
                  ? `Current openings are unknown. The list from ${scrapedAtLabel} may be out of date.`
                  : "Tender data is unavailable right now."}
              </p>
              <a href={MAHATENDERS_ORG_URL} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-civic underline underline-offset-4">
                Check mahatenders.gov.in
              </a>
            </div>
          ) : (
            <div className="mt-1 text-[11px] leading-4 text-text-muted">Tender list as of {scrapedAtLabel}</div>
          )}
        </div>
        {openCount !== null && (
          <div className="shrink-0 text-right">
            <div className="font-mono text-lg font-semibold text-civic">{openCount}</div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Open</div>
          </div>
        )}
      </div>

      {openCount !== null && openCount > 0 && (
        <div className="mt-2 grid grid-cols-2 divide-x divide-border border border-border bg-paper text-center shadow-ledger">
          <div className="p-2">
            <div className="font-mono text-sm font-semibold text-accent-green">
              {openValue > 0 ? formatCurrency(openValue) : "-"}
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Listed value</div>
          </div>
          <div className="p-2">
            <div className="font-mono text-sm font-semibold text-text-secondary">{formatClosingDate(nextClose)}</div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Next close</div>
          </div>
        </div>
      )}
    </div>
  );
}

function TenderMeta({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-2">
      <span className="font-semibold uppercase tracking-[0.12em]">{label}</span>
      <span className={strong ? "font-semibold text-text-secondary" : "text-text-secondary"}>{value}</span>
    </div>
  );
}

function departmentLabel(orgChain: string): string {
  const leaf = orgChain
    .split("||")
    .map((part) => part.trim())
    .filter(Boolean)
    .at(-1);

  return leaf ?? "\u2014";
}

function formatClosingDate(value: string | null): string {
  if (!value) return "-";
  return value;
}

type TenderClosingStatus = "open" | "closed" | "unknown";

export function activeTenderClosingStatus(closingMs: number | null, nowMs: number): TenderClosingStatus {
  if (closingMs === null) return "unknown";
  return closingMs > nowMs ? "open" : "closed";
}
