"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import AboutPanel from "@/components/AboutPanel";
import DataProvenance from "@/components/DataProvenance";
import DossierPanel, { type DossierTab } from "@/components/DossierPanel";
import ErrorBoundary from "@/components/ErrorBoundary";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import SearchFilterBar from "@/components/SearchFilterBar";
import SidePanelShell from "@/components/SidePanelShell";
import StatsBar from "@/components/StatsBar";
import ThemeToggle from "@/components/ThemeToggle";
import { computeDossiers, computeStats, sortDossiers, type DossierSort } from "@/lib/data/aggregate";
import { projectsToCsv } from "@/lib/data/csv";
import { daysOverdue, deriveDisruption, missedMonsoonDeadline, todayIST } from "@/lib/data/derive";
import { applyFilters, isFilterActive } from "@/lib/data/filter";
import type { ActiveTender, DisruptionStatus, FilterState, Meta, Project } from "@/lib/data/types";
import { formatTimestampIST } from "@/lib/format";
import type { PlaceResult, PlaceTarget } from "@/lib/search/geocode";
import { SIDE_PANEL_COLLAPSED_CLASS, SIDE_PANEL_COLLAPSED_KEY } from "@/lib/side-panel";

const MumbaiMap = dynamic(() => import("@/components/Map/MumbaiMap"), {
  ssr: false,
  loading: () => <MapPlaceholder label="Loading map" />,
});

export interface DashboardProps {
  /** Non-Deleted projects; the server drops Deleted rows before rendering. */
  projects: Project[];
  meta: Meta;
  activeTenders: ActiveTender[];
  activeTendersScrapedAt: string | null;
  /** IST date the server rendered with; the client moves to its own date after hydration. */
  renderedTodayIST: string;
  roadsUrl: string;
}

const DEFAULT_FILTERS: FilterState = {
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
};

const TODAY_RECHECK_MS = 60 * 1000;

export default function Dashboard({
  projects,
  meta,
  activeTenders,
  activeTendersScrapedAt,
  renderedTodayIST,
  roadsUrl,
}: DashboardProps) {
  const currentTodayIST = useCurrentTodayIST(renderedTodayIST);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [requestedRoadId, setRequestedRoadId] = useState<string | null>(null);
  const [placeTarget, setPlaceTarget] = useState<PlaceTarget | null>(null);
  const [activeTab, setActiveTab] = useState<DossierTab>("contractors");
  const [selectedContractor, setSelectedContractor] = useState<string | null>(null);
  const [showAllContractors, setShowAllContractors] = useState(false);
  const [contractorSort, setContractorSort] = useState<DossierSort>("overdue");
  const [isMobileDossierOpen, setIsMobileDossierOpen] = useState(false);
  const [sidePanelCollapsed, setSidePanelCollapsed] = useSidePanelCollapsed();

  const model = useDashboardModel(projects, filters, currentTodayIST);
  const selectedProject = requestedRoadId ? model.projectById.get(requestedRoadId) ?? null : null;
  const selectedProjectId = selectedProject?.id ?? null;

  const selectRoad = useCallback(
    (projectId: string | null) => {
      setRequestedRoadId(projectId);
      writeRoadParam(projectId);
      if (projectId) {
        setIsMobileDossierOpen(false);
        setSidePanelCollapsed(false);
      }
    },
    [setSidePanelCollapsed]
  );

  const handleRoadParam = useCallback(
    (roadId: string | null) => {
      // A ?road= that names no listed project (unknown or Deleted) is dropped from the URL.
      if (roadId && !model.projectById.has(roadId)) {
        writeRoadParam(null);
        setRequestedRoadId(null);
        return;
      }
      setRequestedRoadId(roadId);
    },
    [model.projectById]
  );

  const handleSearchRoadSelect = useCallback(
    (projectId: string) => {
      setPlaceTarget(null);
      selectRoad(projectId);
    },
    [selectRoad]
  );

  const handleSearchContractorSelect = useCallback(
    (name: string) => {
      setPlaceTarget(null);
      selectRoad(null);
      setFilters((prev) => ({ ...prev, ward: null, contractor: name }));
      setActiveTab("contractors");
      setSelectedContractor(name);
      setShowAllContractors(false);
      setSidePanelCollapsed(false);
      if (window.matchMedia("(max-width: 767px)").matches) {
        setIsMobileDossierOpen(true);
      }
    },
    [selectRoad, setSidePanelCollapsed]
  );

  const handleSearchPlaceSelect = useCallback((place: PlaceResult) => {
    setPlaceTarget({ lat: place.lat, lng: place.lng, label: place.name, ...(place.extent ? { extent: place.extent } : {}) });
  }, []);

  const handleDisruptionToggle = useCallback((disruption: DisruptionStatus) => {
    setFilters((prev) => ({
      ...prev,
      disruptions: prev.disruptions.includes(disruption)
        ? prev.disruptions.filter((d) => d !== disruption)
        : [...prev.disruptions, disruption],
    }));
  }, []);

  const handleExport = useCallback(() => {
    downloadCsv(projectsToCsv(model.filteredProjects, currentTodayIST), `mumbai-road-projects-${currentTodayIST}.csv`);
  }, [model.filteredProjects, currentTodayIST]);

  const sortedContractors = useMemo(() => sortDossiers(model.dossiers, contractorSort), [model.dossiers, contractorSort]);
  const dossierPanelProps = {
    activeTab,
    onActiveTabChange: setActiveTab,
    sortedContractors,
    selectedContractor,
    showAllContractors,
    contractorSort,
    onContractorSortChange: setContractorSort,
    onContractorSelect: setSelectedContractor,
    onShowAllContractorsChange: setShowAllContractors,
    activeTenders,
    activeTendersScrapedAt,
  };

  const roadDetail = selectedProject ? (
    <RoadDetailPanel
      project={selectedProject}
      disruptionStatus={deriveDisruption(selectedProject, currentTodayIST)}
      daysOverdue={daysOverdue(selectedProject, currentTodayIST)}
      currentTodayIST={currentTodayIST}
      onClose={() => selectRoad(null)}
      notInFilterView={!model.visibleProjectIds.has(selectedProject.id)}
    />
  ) : null;

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-background text-text-primary md:h-[100dvh] md:overflow-hidden">
      <Suspense fallback={null}>
        <RoadParamSync onRoadParam={handleRoadParam} />
      </Suspense>

      <DashboardHeader scrapedAt={meta.scrapedAt} onExport={handleExport} />

      <main className="flex min-h-0 flex-1 flex-col">
        <StatsBar stats={model.statsBarPayload} activeDisruptions={filters.disruptions} onDisruptionToggle={handleDisruptionToggle} />

        <SearchFilterBar
          projects={projects}
          wards={model.wardList}
          contractors={model.contractorNames}
          filters={filters}
          onFilterChange={setFilters}
          currentTodayIST={currentTodayIST}
          onSelectRoad={handleSearchRoadSelect}
          onSelectContractor={handleSearchContractorSelect}
          onSelectPlace={handleSearchPlaceSelect}
          monsoonMissedCount={model.monsoonMissedCount}
        />

        <DataProvenance
          meta={meta}
          projectGeometryCoverage={model.projectGeometryCoverage}
          className="border-b border-border-muted bg-surface"
        />

        <div className="relative flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
          <section
            className="relative h-[360px] flex-none border-b-2 border-border md:h-auto md:min-h-0 md:flex-1 md:border-b-0"
            aria-label="Mumbai road disruption map"
          >
            <noscript>
              <MapPlaceholder label="The map needs JavaScript. Statistics, filters' counts, and reports work without it." />
            </noscript>
            <ErrorBoundary fallback={(retry) => <MapPlaceholder label="The map failed to load" onRetry={retry} />}>
              <MumbaiMap
                roadsUrl={roadsUrl}
                projectById={model.projectById}
                visibleProjectIds={model.visibleProjectIds}
                hasActiveFilters={isFilterActive(filters)}
                currentTodayIST={currentTodayIST}
                selectedProjectId={selectedProjectId}
                onProjectSelect={selectRoad}
                placeTarget={placeTarget}
                onPlaceTargetDismiss={() => setPlaceTarget(null)}
              />
            </ErrorBoundary>
          </section>

          {roadDetail ? (
            <>
              <div className="md:hidden">{roadDetail}</div>
              <SidePanelShell
                panelId="desktop-road-detail-panel"
                label="road details panel"
                reopenLabel="Road details"
                collapsed={sidePanelCollapsed}
                onCollapsedChange={setSidePanelCollapsed}
              >
                {roadDetail}
              </SidePanelShell>
            </>
          ) : (
            <>
              <SidePanelShell
                panelId="desktop-dossier-panel"
                label="contractors and tenders panel"
                reopenLabel="Contractors & tenders"
                collapsed={sidePanelCollapsed}
                onCollapsedChange={setSidePanelCollapsed}
              >
                <DossierPanel idPrefix="desktop" className="flex h-full" {...dossierPanelProps} />
              </SidePanelShell>
              <MobileDossierSheet
                open={isMobileDossierOpen}
                onOpenChange={setIsMobileDossierOpen}
                contractorCount={sortedContractors.length}
              >
                <DossierPanel idPrefix="mobile" className="flex min-h-0 flex-1" {...dossierPanelProps} />
              </MobileDossierSheet>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function useDashboardModel(projects: Project[], filters: FilterState, currentTodayIST: string) {
  const filteredProjects = useMemo(
    () => applyFilters(projects, filters, currentTodayIST),
    [projects, filters, currentTodayIST]
  );

  // Dossiers follow "area filters scope, status filters don't" (decisions.md D-7).
  const { ward, contractor } = filters;
  const dossiers = useMemo(() => {
    const areaFilters: FilterState = { ...DEFAULT_FILTERS, ward, contractor };
    return computeDossiers(applyFilters(projects, areaFilters, currentTodayIST), currentTodayIST);
  }, [projects, ward, contractor, currentTodayIST]);

  const statsBarPayload = useMemo(() => {
    const stats = computeStats(filteredProjects, currentTodayIST);
    return {
      totalProjects: stats.total_projects,
      overdueCount: stats.overdue_count,
      awaitingCloseoutCount: stats.awaiting_closeout_count,
      neglectedCount: stats.neglected_count,
      activeCount: stats.active_count,
      completedCount: stats.completed_count,
      disruptedKm: `${stats.total_disrupted_km.toFixed(1)} km`,
      // "Contractors currently in view" counts the fully filtered set, unlike the dossier list.
      contractors: new Set(filteredProjects.map((project) => project.contractor)).size,
    };
  }, [filteredProjects, currentTodayIST]);

  const listed = useMemo(() => projects.filter((project) => project.status !== "Deleted"), [projects]);

  const derivedLists = useMemo(
    () => ({
      // Every selection path resolves through this map, so Deleted ids never open a panel.
      projectById: new Map(listed.map((project) => [project.id, project])),
      wardList: uniqueSorted(listed.map((project) => project.ward)),
      contractorNames: uniqueSorted(listed.map((project) => project.contractor)),
      projectGeometryCoverage:
        listed.length === 0 ? null : listed.filter((project) => project.hasGeometry).length / listed.length,
    }),
    [listed]
  );

  const monsoonMissedCount = useMemo(
    () => listed.filter((project) => missedMonsoonDeadline(project, currentTodayIST)).length,
    [listed, currentTodayIST]
  );

  const visibleProjectIds = useMemo(
    () => new Set(filteredProjects.map((project) => project.id)),
    [filteredProjects]
  );

  return { filteredProjects, dossiers, statsBarPayload, monsoonMissedCount, visibleProjectIds, ...derivedLists };
}

function DashboardHeader({ scrapedAt, onExport }: { scrapedAt: string; onExport: () => void }) {
  return (
    <header className="border-b-2 border-border bg-surface px-3 py-2 md:px-6 md:py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-civic sm:block">
            Tracking BMC road works, mainly the ₹17,000-crore concretisation programme
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:mt-1">
            <h1 className="min-w-0 text-xl font-extrabold leading-none tracking-tight md:text-3xl">
              Mumbai Roads Monitor
            </h1>
            <AboutPanel />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-sm text-text-muted sm:gap-3">
          <span className="hidden md:inline">
            Last refreshed <span className="font-medium text-text-secondary">{formatTimestampIST(scrapedAt)}</span>
          </span>
          <a
            href="https://github.com/tanayjain14/mumbai-roads-monitor"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View source on GitHub"
            title="View source on GitHub"
            className="pressable inline-flex h-11 w-11 shrink-0 items-center justify-center border border-border bg-surface-elevated text-text-secondary transition-colors hover:border-civic hover:text-civic"
          >
            <GitHubIcon />
          </a>
          <ThemeToggle />
          <button
            type="button"
            onClick={onExport}
            className="pressable min-h-11 border border-border bg-surface-elevated px-3 py-2 text-sm font-semibold text-text-primary shadow-ledger transition-colors hover:bg-paper sm:px-4"
          >
            <span className="sm:hidden">CSV</span>
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function MobileDossierSheet({
  open,
  onOpenChange,
  contractorCount,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractorCount: number;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="border-t border-border bg-surface px-4 py-3 md:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="mobile-dossier-panel"
          onClick={() => onOpenChange(true)}
          className="pressable flex min-h-11 w-full items-center justify-between border border-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-text-primary shadow-ledger"
        >
          <span>Contractors and tenders</span>
          <span className="text-civic">{contractorCount.toLocaleString("en-IN")}</span>
        </button>
      </div>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close dossier panel"
            className="fixed inset-0 z-backdrop bg-text-primary/25 md:hidden"
            onClick={() => onOpenChange(false)}
          />
          <div
            id="mobile-dossier-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Contractors and tenders"
            className="sheet-ledger-shadow fixed inset-x-0 bottom-0 z-sheet h-[78dvh] border-t-2 border-border bg-surface md:hidden"
          >
            <div className="flex h-full flex-col">
              <div className="flex min-h-12 items-center justify-between border-b border-border px-4">
                <div className="text-sm font-semibold">Contractors and tenders</div>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="min-h-11 px-3 text-sm font-semibold text-civic"
                >
                  Close
                </button>
              </div>
              {children}
            </div>
          </div>
        </>
      )}
    </>
  );
}

function MapPlaceholder({ label, onRetry }: { label: string; onRetry?: () => void }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-paper p-4">
      <div className="max-w-sm border border-border bg-surface px-5 py-4 text-center shadow-ledger">
        {!onRetry && <div className="mx-auto h-2 w-24 animate-pulse bg-civic" />}
        <div className={`text-sm font-medium text-text-secondary ${onRetry ? "" : "mt-3"}`}>{label}</div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="pressable mt-3 min-h-11 border border-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-text-primary shadow-ledger transition-colors hover:bg-paper"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Reads ?road= so deep links and back/forward select a road. Isolated in its own Suspense
 * boundary because useSearchParams opts its subtree out of static rendering; the rest of the
 * dashboard stays server-rendered.
 */
function RoadParamSync({ onRoadParam }: { onRoadParam: (roadId: string | null) => void }) {
  const roadId = useSearchParams().get("road");

  useEffect(() => {
    onRoadParam(roadId);
  }, [roadId, onRoadParam]);

  return null;
}

/** Selection is URL-backed; replaceState keeps it shareable without a server round trip. */
function writeRoadParam(projectId: string | null) {
  const url = new URL(window.location.href);
  if (projectId) {
    url.searchParams.set("road", projectId);
  } else {
    url.searchParams.delete("road");
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function useCurrentTodayIST(renderedTodayIST: string): string {
  const [currentTodayIST, setCurrentTodayIST] = useState(renderedTodayIST);

  useEffect(() => {
    const sync = () => setCurrentTodayIST(todayIST());
    sync();
    const timer = window.setInterval(sync, TODAY_RECHECK_MS);
    return () => window.clearInterval(timer);
  }, []);

  return currentTodayIST;
}

function useSidePanelCollapsed(): [boolean, (collapsed: boolean) => void] {
  const [collapsed, setCollapsedState] = useState(false);

  useEffect(() => {
    setCollapsedState(document.documentElement.classList.contains(SIDE_PANEL_COLLAPSED_CLASS));
  }, []);

  const setCollapsed = useCallback((next: boolean) => {
    setCollapsedState(next);
    document.documentElement.classList.toggle(SIDE_PANEL_COLLAPSED_CLASS, next);
    try {
      window.localStorage.setItem(SIDE_PANEL_COLLAPSED_KEY, next ? "true" : "false");
    } catch {
      // The visible state still applies if storage is unavailable.
    }
  }, []);

  return [collapsed, setCollapsed];
}

function uniqueSorted(values: readonly (string | null)[]): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value)))).sort();
}

function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function GitHubIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.52 2.87 8.36 6.84 9.72.5.1.68-.22.68-.5 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.32 9.32 0 0 1 12 6.48c.85 0 1.7.12 2.5.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.38-.01 2.49-.01 2.83 0 .28.18.6.69.5A10.08 10.08 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z" />
    </svg>
  );
}
