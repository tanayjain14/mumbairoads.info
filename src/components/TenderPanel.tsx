"use client";

import { useMemo } from "react";
import type { ActiveTender } from "@/lib/data/types";
import { formatCurrency } from "@/lib/format";

interface TenderPanelProps {
  tenders: ActiveTender[];
}

export default function TenderPanel({ tenders }: TenderPanelProps) {
  const sortedTenders = useMemo(() => {
    return [...tenders].sort((a, b) => {
      const aTime = parseMahatendersDate(a.closingDate);
      const bTime = parseMahatendersDate(b.closingDate);
      return aTime - bTime || a.tenderId.localeCompare(b.tenderId);
    });
  }, [tenders]);

  const totalEstimatedValue = useMemo(() => {
    return tenders.reduce((sum, tender) => sum + (tender.estValueRupees ?? 0), 0);
  }, [tenders]);

  return (
    <section className="flex h-full flex-col" aria-labelledby="open-tenders-heading">
      <div className="border-b border-border bg-surface px-3 py-3">
        <div className="flex items-start justify-between gap-3 border border-border bg-surface-elevated p-3 shadow-ledger">
          <div className="min-w-0">
            <h2 id="open-tenders-heading" className="text-sm font-extrabold uppercase tracking-[0.12em] text-text-secondary">
              Open tenders
            </h2>
            <div className="mt-1 text-xs leading-5 text-text-muted">
              Active BMC Roads tenders from mahatenders.gov.in
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="font-mono text-lg font-semibold text-civic">{tenders.length}</div>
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
                {formatClosingDate(sortedTenders[0]?.closingDate ?? null)}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">Next close</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto bg-paper p-3">
        {sortedTenders.length === 0 ? (
          <div className="border border-dashed border-border bg-surface px-4 py-8 text-center shadow-ledger">
            <div className="font-semibold text-text-secondary">No open road tenders right now</div>
            <div className="mx-auto mt-2 max-w-[28ch] text-xs leading-5 text-text-muted">
              The dashboard will show active mahatenders rows when the scraper finds open Roads department work.
            </div>
          </div>
        ) : (
          <div className="space-y-3" role="list">
            {sortedTenders.map((tender) => (
              <article
                key={tender.tenderId}
                role="listitem"
                className="border border-border bg-surface-elevated p-3 shadow-ledger"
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
                      Est. value
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 border-t border-border-muted pt-3 text-xs text-text-muted">
                  <TenderMeta label="Closing" value={formatClosingDate(tender.closingDate)} strong />
                  <TenderMeta label="Department" value={departmentLabel(tender.orgChain)} />
                  {tender.wardHint && <TenderMeta label="Ward hint" value={tender.wardHint} />}
                  {tender.category && <TenderMeta label="Category" value={tender.category} />}
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                  <span className="border border-border-muted bg-paper px-2 py-1">{tender.refNo}</span>
                  <span className="border border-border-muted bg-paper px-2 py-1">{tender.tenderId}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function TenderMeta({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[5rem_1fr] gap-2">
      <span className="font-semibold uppercase tracking-[0.12em]">{label}</span>
      <span className={strong ? "font-semibold text-text-secondary" : "text-text-secondary"}>{value}</span>
    </div>
  );
}

function departmentLabel(orgChain: string): string {
  const parts = orgChain.split("||").map((part) => part.trim()).filter(Boolean);
  const department = parts.find((part) => part.toLowerCase() === "roads and traffic department");
  return department ?? parts.at(-1) ?? orgChain;
}

function formatClosingDate(value: string | null): string {
  if (!value) return "-";
  return value;
}

function parseMahatendersDate(value: string): number {
  const match = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2})\s+(AM|PM)$/);
  if (!match) return Number.MAX_SAFE_INTEGER;

  const [, day, monthName, year, hourText, minuteText, meridiem] = match;
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(
    monthName.toLowerCase(),
  );
  if (month === -1) return Number.MAX_SAFE_INTEGER;

  let hour = Number(hourText);
  if (meridiem === "PM" && hour !== 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;

  return Date.UTC(Number(year), month, Number(day), hour, Number(minuteText));
}
