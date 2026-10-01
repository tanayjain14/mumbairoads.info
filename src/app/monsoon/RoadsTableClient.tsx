"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Project } from "@/lib/data/types";
import { wardToSlug } from "@/lib/data/ward-slug";

export const ROADS_PAGE_SIZE = 15;

export interface MonsoonRoad extends Project {
  overdueDays: number;
}

interface RoadsTableClientProps {
  roads: MonsoonRoad[];
}

export default function RoadsTableClient({ roads }: RoadsTableClientProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const pageCount = Math.max(1, Math.ceil(roads.length / ROADS_PAGE_SIZE));
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const start = safePageIndex * ROADS_PAGE_SIZE;
  const end = Math.min(start + ROADS_PAGE_SIZE, roads.length);

  const visibleRoads = useMemo(() => roads.slice(start, end), [roads, start, end]);
  const canGoPrevious = safePageIndex > 0;
  const canGoNext = end < roads.length;

  return (
    <section className="min-w-0 border border-border bg-surface-elevated shadow-ledger">
      <div className="border-b border-border bg-surface p-4">
        <h2 className="text-sm font-extrabold tracking-tight">Roads BMC lists In Progress</h2>
      </div>
      {roads.length > 0 ? (
        <>
          <div className="wide-table-scroll overflow-x-auto">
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
                {visibleRoads.map((road) => (
                  <tr key={road.id} className="align-top">
                    <td className="wrap-break-word px-4 py-3 font-medium">
                      <Link
                        href={`/?road=${road.id}`}
                        className="font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
                      >
                        {road.roadName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text-secondary">{formatWard(road.ward)}</td>
                    <td className="wrap-break-word px-4 py-3 text-text-secondary">{road.contractor}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-accent-red">
                      {road.overdueDays}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-border bg-surface px-4 py-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <div>
              Showing {start + 1}-{end} of {roads.length.toLocaleString("en-IN")}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
                disabled={!canGoPrevious}
                className="pressable min-h-11 border border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic disabled:cursor-not-allowed disabled:opacity-50"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => setPageIndex((current) => Math.min(pageCount - 1, current + 1))}
                disabled={!canGoNext}
                className="pressable min-h-11 border border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="p-5 text-sm text-text-muted">No roads match this monsoon deadline view.</div>
      )}
    </section>
  );
}

function formatWard(ward: string | null) {
  if (!ward) return <span>Unavailable</span>;

  return (
    <Link
      href={`/ward/${wardToSlug(ward)}`}
      className="font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
    >
      {ward}
    </Link>
  );
}
