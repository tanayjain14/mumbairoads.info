"use client";

import { useMemo, useState } from "react";
import type { ActiveTender } from "@/lib/data/types";
import { formatCurrency, formatDateIST } from "@/lib/format";

interface TenderPanelProps {
  tenders: ActiveTender[];
  scrapedAt?: string | null;
}

export default function TenderPanel({ tenders, scrapedAt = null }: TenderPanelProps) {
  const totalEstimatedValue = useMemo(() => {
    return tenders.reduce((sum, tender) => sum + (tender.estValueRupees ?? 0), 0);
  }, [tenders]);

  const [nowMs] = useState(Date.now);
  const items = tenders.map((tender) => ({
    tender,
    status: activeTenderClosingStatus(tender.closingDate, nowMs),
  }));
  const openCount = items.filter((item) => item.status !== "closed").length;
  const scrapedAtLabel = formatDateIST(scrapedAt);

  return (
    <section className="flex h-full flex-col" aria-labelledby="open-tenders-heading">
      <TenderSummary
        tenders={tenders}
        openCount={openCount}
        totalEstimatedValue={totalEstimatedValue}
        scrapedAtLabel={scrapedAtLabel}
      />

      <div className="flex-1 overflow-y-auto bg-paper p-3">
        {tenders.length === 0 ? (
          <div className="border border-dashed border-border bg-surface px-4 py-8 text-center shadow-ledger">
            <div className="mx-auto max-w-[32ch] text-sm font-semibold leading-6 text-text-secondary">
              Open BMC Roads tenders from mahatenders.gov.in will appear here when any are published.
            </div>
          </div>
        ) : (
          <div className="space-y-3" role="list">
            {items.map(({ tender, status }) => (
              <TenderCard key={tender.tenderId} tender={tender} status={status} />
            ))}
          </div>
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

      <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">
        <span className="border border-border-muted bg-paper px-2 py-1">{tender.refNo}</span>
        <span className="border border-border-muted bg-paper px-2 py-1">{tender.tenderId}</span>
      </div>
    </article>
  );
}

function TenderSummary({
  tenders,
  openCount,
  totalEstimatedValue,
  scrapedAtLabel,
}: {
  tenders: ActiveTender[];
  openCount: number;
  totalEstimatedValue: number;
  scrapedAtLabel: string | null;
}) {
  return (
    <div className="border-b border-border bg-surface px-3 py-3">
      <div className="flex items-start justify-between gap-3 border border-border bg-surface-elevated p-3 shadow-ledger">
        <div className="min-w-0">
          <h2 id="open-tenders-heading" className="text-sm font-extrabold uppercase tracking-[0.12em] text-text-secondary">
            Open tenders
          </h2>
          <div className="mt-1 text-xs leading-5 text-text-muted">
            Active BMC Roads tenders from mahatenders.gov.in
          </div>
          {scrapedAtLabel && (
            <div className="mt-1 text-[11px] leading-4 text-text-muted">
              Tender list as of {scrapedAtLabel}
            </div>
          )}
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-lg font-semibold text-civic">{openCount}</div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Open</div>
        </div>
      </div>

      {tenders.length > 0 && (
        <div className="mt-2 grid grid-cols-2 divide-x divide-border border border-border bg-paper text-center shadow-ledger">
          <div className="p-2">
            <div className="font-mono text-sm font-semibold text-accent-green">
              {totalEstimatedValue > 0 ? formatCurrency(totalEstimatedValue) : "-"}
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Listed value</div>
          </div>
          <div className="p-2">
            <div className="font-mono text-sm font-semibold text-text-secondary">
              {formatClosingDate(tenders[0]?.closingDate ?? null)}
            </div>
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

const MONTH_ABBREVIATIONS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const CLOSING_DATE_PATTERN = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i;

export type TenderClosingStatus = "open" | "closed" | "unknown";

/**
 * Parses a mahatenders closing date such as "06-Jul-2026 04:00 PM" (IST civil time)
 * into epoch milliseconds. Uses an explicit month-abbreviation map rather than
 * locale-dependent Date parsing. Returns null for unrecognized formats.
 */
export function parseIstClosingTimestamp(closingDate: string): number | null {
  const match = CLOSING_DATE_PATTERN.exec(closingDate.trim());
  if (!match) return null;

  const [, rawDay, rawMonth, rawYear, rawHour, rawMinute, meridiem] = match;
  const monthIndex = MONTH_ABBREVIATIONS[rawMonth.toLowerCase()];
  if (monthIndex === undefined) return null;

  const day = Number(rawDay);
  const year = Number(rawYear);
  const minute = Number(rawMinute);
  let hour = Number(rawHour);
  if (day < 1 || day > 31 || hour < 1 || hour > 12 || minute > 59) return null;

  if (meridiem.toUpperCase() === "PM" && hour !== 12) hour += 12;
  if (meridiem.toUpperCase() === "AM" && hour === 12) hour = 0;

  return Date.UTC(year, monthIndex, day, hour, minute) - IST_OFFSET_MS;
}

/** Open unless the closing instant has passed; unparseable dates stay treated as open. */
export function activeTenderClosingStatus(closingDate: string, nowMs: number): TenderClosingStatus {
  const closingMs = parseIstClosingTimestamp(closingDate);
  if (closingMs === null) return "unknown";
  return closingMs > nowMs ? "open" : "closed";
}
