import type { Meta } from "@/lib/data/types";
import { formatTimestampIST } from "@/lib/format";

interface DataProvenanceProps {
  meta: Meta | null | undefined;
  className?: string;
}

function formatMatchRate(meta: Meta | null | undefined): string {
  if (!meta) return "Unavailable";
  return `${(meta.validation.joinMatchRate * 100).toFixed(1)}%`;
}

export default function DataProvenance({ meta, className = "" }: DataProvenanceProps) {
  const refreshedAt = formatTimestampIST(meta?.scrapedAt);
  const matchRate = formatMatchRate(meta);

  return (
    <details className={`group text-xs text-text-muted ${className}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 outline-none md:gap-3 md:px-6">
        <span className="min-w-0">
          <span className="md:hidden">Data: BMC · updated daily</span>
          <span className="hidden md:inline">
            Data: BMC roads.mcgm.gov.in public dashboard · updated daily · last refreshed{" "}
            <span className="font-medium text-text-secondary">{refreshedAt}</span>
          </span>
        </span>
        <span className="shrink-0 border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-text-primary shadow-ledger transition-transform group-open:translate-x-px group-open:translate-y-px group-open:shadow-none">
          <span className="md:hidden">About</span>
          <span className="hidden md:inline">About this data</span>
        </span>
      </summary>
      <div className="border-t border-border-muted bg-paper px-3 py-3 leading-6 text-text-secondary md:px-6">
        <p className="mb-2">
          Data: BMC roads.mcgm.gov.in public dashboard · updated daily · last refreshed{" "}
          <span className="font-medium text-text-secondary">{refreshedAt}</span>
        </p>
        <p>
          Road records are joined to BMC road-layer geometry at a {matchRate} match rate. Disruption statuses are
          derived from BMC status plus start and end dates at view time. Deleted projects are excluded from views but
          kept in the data files.
        </p>
      </div>
    </details>
  );
}
