"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ReportCard } from "@/components/report/ReportPrimitives";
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
    <ReportCard title="Roads BMC lists In Progress">
      {roads.length > 0 ? (
        <>
          <div className="wide-table-scroll overflow-x-auto">
            <table className="data-table min-w-[600px] table-fixed">
              <colgroup>
                <col className="w-[36%]" />
                <col className="w-[11%]" />
                <col className="w-[33%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead>
                <tr>
                  <th>Road</th>
                  <th>Ward</th>
                  <th>Contractor</th>
                  <th className="text-right">Days overdue</th>
                </tr>
              </thead>
              <tbody>
                {visibleRoads.map((road) => (
                  <tr key={road.id}>
                    <td>
                      <Link href={`/?road=${road.id}`} className="link">
                        {road.roadName}
                      </Link>
                    </td>
                    <td className="text-text-secondary">{formatWard(road.ward)}</td>
                    <td className="text-text-secondary">{road.contractor}</td>
                    <td className="text-right font-semibold text-accent-red">{road.overdueDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-text-muted">
            <div>
              Showing {start + 1}-{end} of {roads.length.toLocaleString("en-IN")}
            </div>
            <div className="flex">
              <button
                type="button"
                onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
                disabled={!canGoPrevious}
                className="btn rounded-r-none"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => setPageIndex((current) => Math.min(pageCount - 1, current + 1))}
                disabled={!canGoNext}
                className="btn -ml-px rounded-l-none"
              >
                Next
              </button>
            </div>
          </div>
        </>
      ) : (
        <p className="px-5 pb-5 text-sm text-text-muted">No roads match this monsoon deadline view.</p>
      )}
    </ReportCard>
  );
}

function formatWard(ward: string | null) {
  if (!ward) return <span>Unavailable</span>;

  return (
    <Link href={`/ward/${wardToSlug(ward)}`} className="link">
      {ward}
    </Link>
  );
}
