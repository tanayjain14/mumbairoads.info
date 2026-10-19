"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import type { Meta } from "@/lib/data/types";
import { formatDateIST, formatTimestampIST } from "@/lib/format";

interface DataProvenanceProps {
  meta: Meta | null | undefined;
  /** Share (0-1) of non-deleted projects that have map geometry; null while loading. */
  projectGeometryCoverage?: number | null;
  className?: string;
}

const STORAGE_KEY = "provenanceCollapsed";
const ABOUT_PANEL_ID = "data-provenance-about";
const BMC_PUBLIC_DASHBOARD_URL = "https://roads.mcgm.gov.in/publicdashboard/";
const FRESHNESS_LIMIT_MS = 36 * 60 * 60 * 1000;

function formatMatchRate(meta: Meta | null | undefined): string {
  if (!meta) return "Unavailable";
  return `${(meta.validation.joinMatchRate * 100).toFixed(1)}%`;
}

function BmcDashboardLink() {
  return (
    <a
      href={BMC_PUBLIC_DASHBOARD_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-civic underline-offset-2 transition-colors hover:text-text-primary hover:underline"
    >
      BMC roads.mcgm.gov.in public dashboard
    </a>
  );
}

export default function DataProvenance({
  meta,
  projectGeometryCoverage = null,
  className = "",
}: DataProvenanceProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  // Staleness depends on the viewer's clock, so it is decided after hydration; the
  // server-rendered markup (built right after the refresh) always matches the first render.
  const [observedAt, setObservedAt] = useState<number | null>(null);
  const refreshedAt = formatTimestampIST(meta?.scrapedAt);
  const bmcEditedOn = formatDateIST(meta?.roadLayerLastEditedAt);
  const isStale = observedAt !== null && isTimestampStale(meta?.scrapedAt, observedAt);
  const matchRate = formatMatchRate(meta);
  const projectCoverage =
    projectGeometryCoverage === null ? null : `${(projectGeometryCoverage * 100).toFixed(0)}%`;

  useEffect(() => {
    setObservedAt(Date.now());
  }, []);

  useLayoutEffect(() => {
    try {
      setIsCollapsed(window.localStorage.getItem(STORAGE_KEY) === "true");
    } catch {
      setIsCollapsed(false);
    }
  }, []);

  function setPersistedCollapsed(nextCollapsed: boolean) {
    setIsCollapsed(nextCollapsed);

    try {
      window.localStorage.setItem(STORAGE_KEY, String(nextCollapsed));
    } catch {
      // Collapse still works if storage is unavailable.
    }
  }

  if (isCollapsed) {
    return (
      <div className="bg-background px-3 py-0 md:px-6">
        <button
          type="button"
          aria-expanded={false}
          aria-label="Show data provenance details"
          onClick={() => {
            setPersistedCollapsed(false);
            setIsAboutOpen(true);
          }}
          className="pressable relative inline-flex h-6 items-center gap-1.5 border border-border bg-surface-elevated px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-text-secondary shadow-ledger transition-colors before:absolute before:-inset-x-2 before:-inset-y-2.5 hover:border-civic hover:text-civic"
        >
          <span
            aria-hidden="true"
            className="flex h-4 w-4 items-center justify-center rounded-full border border-border-muted font-mono text-[10px] text-civic"
          >
            i
          </span>
          <span className={isStale ? "text-accent-red" : undefined}>{isStale ? "Data stale" : "Data"}</span>
        </button>
      </div>
    );
  }

  return (
    <section className={`text-xs text-text-muted ${className}`} aria-label="Data provenance">
      <div className="flex min-h-11 items-center justify-between gap-2 px-3 py-2 md:gap-3 md:px-6">
        <span className="min-w-0">
          <span className={`md:hidden ${isStale ? "font-semibold text-accent-red" : ""}`}>
            {isStale ? `Data refresh delayed · last ${refreshedAt}` : "Data: BMC · refreshed daily"}
            {bmcEditedOn && <span className="font-normal text-text-muted"> · BMC progress as of {bmcEditedOn}</span>}
          </span>
          <span className="hidden md:inline">
            Data: <BmcDashboardLink /> ·{" "}
            <span className={isStale ? "font-semibold text-accent-red" : undefined}>
              {isStale ? "refresh delayed" : "refreshed daily"}
            </span>{" "}
            · last refreshed{" "}
            <span className="font-medium text-text-secondary">{refreshedAt}</span>
            {bmcEditedOn && (
              <>
                {" "}
                · BMC last updated road progress{" "}
                <span className="font-medium text-text-secondary">{bmcEditedOn}</span>
              </>
            )}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="About this data"
            aria-expanded={isAboutOpen}
            aria-controls={ABOUT_PANEL_ID}
            onClick={() => setIsAboutOpen((open) => !open)}
            className="pressable min-h-11 border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-text-primary shadow-ledger transition-colors hover:border-civic hover:text-civic"
          >
            <span className="md:hidden">About</span>
            <span className="hidden md:inline">About this data</span>
          </button>
          <button
            type="button"
            aria-expanded={true}
            aria-label="Hide data provenance"
            onClick={() => {
              setPersistedCollapsed(true);
              setIsAboutOpen(false);
            }}
            className="pressable inline-flex min-h-11 min-w-11 items-center justify-center border border-border bg-surface-elevated px-3 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic"
          >
            Hide
          </button>
        </div>
      </div>
      {isAboutOpen && (
        <div id={ABOUT_PANEL_ID} className="border-t border-border-muted bg-paper px-3 py-3 leading-6 text-text-secondary md:px-6">
          <p>
            Of the road shapes BMC publishes, {matchRate} are matched to a project record
            {projectCoverage ? (
              <>; {projectCoverage} of listed projects have map geometry — the rest appear in lists and statistics but
              not on the map</>
            ) : null}
            . Disruption statuses are derived from BMC status plus start and end dates at view time. Deleted projects
            are excluded from views but kept in a public history:{" "}
            <a href="/deleted" className="font-medium text-civic underline underline-offset-4">
              roads BMC deleted
            </a>
            . Every rule is written up in the{" "}
            <a href="/methodology" className="font-medium text-civic underline underline-offset-4">
              methodology
            </a>
            .
          </p>
          {bmcEditedOn && (
            <p className="mt-2">
              We re-download BMC&apos;s data daily, but BMC updates it irregularly. Its road-layer records (map
              shapes, phase timelines, PQC progress) were last edited by BMC on {bmcEditedOn}. Project statuses come
              from a separate BMC list that carries no edit dates.
            </p>
          )}
          <p className="mt-2">
            Work codes come from two BMC-supplied fields: contractor-name text and the matched road-layer record. A
            blank work code means BMC&apos;s records for that project carried no code; it does not indicate a problem with
            the contractor attribution.
          </p>
          <p className="mt-2">
            BMC&apos;s own records contain occasional data-entry slips, such as a road tagged with a work code belonging to a
            different contract; the site surfaces these inconsistencies rather than silently correcting them; obviously
            malformed dates are excluded from calculations and flagged, never rewritten into guesses. BMC also
            reschedules start dates in place, so a start date is the currently scheduled window, not when work began;
            completed records whose dates contradict their status stay on the map but are excluded from statistics.
          </p>
          <p className="mt-2">
            City-level program owners are named by designation only: Chief Engineer (Roads &amp; Traffic); Additional
            Municipal Commissioner (Projects).
          </p>
        </div>
      )}
    </section>
  );
}

export function isTimestampStale(timestamp: string | null | undefined, observedAt: number): boolean {
  if (!timestamp) return true;
  const refreshedAt = Date.parse(timestamp);
  if (!Number.isFinite(refreshedAt)) return true;
  return observedAt - refreshedAt > FRESHNESS_LIMIT_MS;
}
