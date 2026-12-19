"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AboutPanel from "@/components/AboutPanel";
import CityTrend from "@/components/CityTrend";
import { OverdueRanking, RoadList } from "@/components/RoadList";
import DataProvenance from "@/components/DataProvenance";
import DossierPanel, { type DossierPanelProps, type DossierTab } from "@/components/DossierPanel";
import ErrorBoundary from "@/components/ErrorBoundary";
import type { MumbaiMapProps } from "@/components/Map/MumbaiMap";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import SearchFilterBar from "@/components/SearchFilterBar";
import SidePanelShell from "@/components/SidePanelShell";
import StatsBar from "@/components/StatsBar";
import ThemeToggle from "@/components/ThemeToggle";
import { isTimestampStale, useFeedTime } from "./useFeedTime";
import { computeDossiers, computeStats, sortDossiers, type DossierSort } from "@/lib/data/aggregate";
import { projectsToCsv } from "@/lib/data/csv";
import { daysOverdue, deriveDisruption, isQuarantinedFromStats, istDateOfInstant, missedMonsoonDeadline, todayIST } from "@/lib/data/derive";
import { weeklyTrend } from "@/lib/data/trend";
import { applyFilters, isFilterActive, toggleDisruption } from "@/lib/data/filter";
import type { ActiveTender, ContractorDossier, DashboardProject, DisruptionStatus, FilterState, Meta } from "@/lib/data/types";
import { formatCoverage, formatDisruptedKm, formatTimestampIST } from "@/lib/format";
import type { PlaceResult, PlaceTarget } from "@/lib/search/geocode";
import { SIDE_PANEL_COLLAPSED_CLASS, SIDE_PANEL_COLLAPSED_KEY } from "@/lib/side-panel";
import { TOP_BARS_COLLAPSED_CLASS, TOP_BARS_COLLAPSED_KEY } from "@/lib/top-bars";

// Start fetching Leaflet before hydration. The map boundary handles load failures at render time.
const loadMap = () => import("@/components/Map/MumbaiMap");
if (typeof window !== "undefined") void loadMap().catch(() => undefined);

const MumbaiMap = dynamic(loadMap, {
  ssr: false,
  loading: () => <MapPlaceholder label="Loading map" />,
});

export interface DashboardProps {
  projectsJson: string;
  roadsUrl: string;
  meta: Meta;
  activeTenders: ActiveTender[];
  activeTendersScrapedAt: string | null;
  /** IST date the server rendered with; the client moves to its own date after hydration. */
  renderedTodayIST: string;
  /** Ids a road was published under before, mapped to its permanent id (decisions.md D-20). */
  roadIdAliases?: Readonly<Record<string, string>>;
  /** Roads BMC deleted after tracking began; their links open the deleted-roads record. */
  deletedRoadIds?: readonly string[];
}

const DEFAULT_FILTERS: FilterState = {
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
};

const TODAY_RECHECK_MS = 60 * 1000;
const NO_ALIASES: Readonly<Record<string, string>> = {};
const NO_IDS: readonly string[] = [];

export default function Dashboard(props: DashboardProps) {
  const { projectsJson, meta, activeTenders, activeTendersScrapedAt, renderedTodayIST, roadsUrl } = props;
  const projects = useMemo(() => JSON.parse(projectsJson) as DashboardProject[], [projectsJson]);
  const { roadIdAliases = NO_ALIASES, deletedRoadIds = NO_IDS } = props;
  const currentTodayIST = useCurrentTodayIST(renderedTodayIST);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const panels = usePanelVisibility();
  const topBars = useTopBarsCollapsed();
  const model = useDashboardModel(projects, filters, currentTodayIST);
  const snapshotDate = istDateOfInstant(meta.scrapedAt);
  const weeks = useMemo(() => weeklyTrend(meta.trend ?? [], snapshotDate), [meta.trend, snapshotDate]);
  const filtered = isFilterActive(filters);
  const dossier = useDossierState(model.dossiers);
  const { selectedProject, selectRoad, handleRoadParam } = useRoadSelection(
    model.projectById,
    panels.revealRoad,
    roadIdAliases,
    deletedRoadIds
  );
  const search = useSearchNavigation({
    selectRoad,
    setFilters,
    showContractor: dossier.showContractor,
    revealDossier: panels.revealDossier,
  });

  const handleDisruptionToggle = useCallback(
    (disruption: DisruptionStatus) => setFilters((prev) => toggleDisruption(prev, disruption)),
    []
  );

  const handleExport = useCallback(() => {
    const csv = projectsToCsv(model.filteredProjects, currentTodayIST);
    downloadCsv(csv, `mumbai-road-projects-${currentTodayIST}.csv`);
  }, [model.filteredProjects, currentTodayIST]);

  function openDossier(tab: DossierTab) {
    selectRoad(null);
    dossier.panelProps.onActiveTabChange(tab);
    dossier.panelProps.onContractorSelect(null);
    panels.revealDossier(window.matchMedia("(max-width: 767px)").matches);
  }

  function selectWard(ward: string | null) {
    search.clearPlaceTarget();
    setFilters((prev) => ({ ...prev, ward }));
    document.querySelector(".city-report")?.scrollTo(0, 0);
    document.querySelector(".dashboard-map-section")?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="dashboard flex min-h-dvh flex-col overflow-x-hidden bg-background text-text-primary md:h-dvh md:overflow-y-auto">
      <Suspense fallback={null}>
        <RoadParamSync onRoadParam={handleRoadParam} />
      </Suspense>

      <DashboardHeader scrapedAt={meta.scrapedAt} onExport={handleExport} onOpen={openDossier} />

      <main className="flex min-h-0 flex-1 flex-col">
        <div id="dashboard-top-bars" className="dashboard-top-bars">
          <SearchFilterBar
            projects={projects}
            wards={model.wardList}
            contractors={model.contractorNames}
            filters={filters}
            onFilterChange={setFilters}
            currentTodayIST={currentTodayIST}
            onSelectRoad={search.onSelectRoad}
            onSelectContractor={search.onSelectContractor}
            onSelectPlace={search.onSelectPlace}
            monsoonMissedCount={model.monsoonMissedCount}
          />
        </div>

        <div className="relative flex flex-1 flex-col md:min-h-[440px] md:flex-row md:overflow-hidden">
          <div className="relative min-w-0 md:flex md:flex-1">
            <TopBarsToggle
              collapsed={topBars.collapsed}
              onToggle={() => {
                if (!topBars.collapsed) panels.setSidePanelCollapsed(true);
                topBars.toggle();
              }}
              summary={`${model.statsBarPayload.overdueCount} overdue · ${model.statsBarPayload.disruptedKm} disrupted`}
            />
            <MapSection
              roadsUrl={roadsUrl}
              projectById={model.projectById}
              visibleProjectIds={model.visibleProjectIds}
              hasActiveFilters={filtered}
              ward={filters.ward}
              onSelectWard={selectWard}
              currentTodayIST={currentTodayIST}
              selectedProjectId={selectedProject?.id ?? null}
              onProjectSelect={selectRoad}
              placeTarget={search.placeTarget}
              onPlaceTargetDismiss={search.clearPlaceTarget}
            />
          </div>

          <aside className="dashboard-top-bars city-report" aria-label="Roadwork report">
            <StatsBar
              stats={model.statsBarPayload}
              filtered={filtered}
              weeks={!filtered && snapshotDate === currentTodayIST ? weeks : undefined}
              activeDisruptions={filters.disruptions}
              onDisruptionToggle={handleDisruptionToggle}
            />
            {filtered && (
              <section className="report-card">
                <div className="flex items-center justify-between gap-2">
                  <h2>
                    {filters.ward ? `Ward ${filters.ward}` : "Matching roads"} · {model.filteredProjects.length} listed
                  </h2>
                  <button className="text-xs font-semibold text-civic" onClick={() => setFilters(DEFAULT_FILTERS)}>
                    Reset filters
                  </button>
                </div>
                <RoadList
                  projects={model.filteredProjects}
                  today={currentTodayIST}
                  onSelect={search.onSelectRoad}
                  showContractor
                />
              </section>
            )}
            <CityTrend weeks={weeks} />
            {!filtered && (
              <OverdueRanking
                projects={projects}
                today={currentTodayIST}
                onWard={selectWard}
                onContractor={search.onSelectContractor}
              />
            )}
            <p aria-label="Project coverage" className="text-xs leading-4 text-text-muted">
              {model.statsBarPayload.coverage}
            </p>
          </aside>

          {selectedProject ? (
            <RoadDetailPanels
              project={selectedProject}
              meta={meta}
              currentTodayIST={currentTodayIST}
              notInFilterView={!model.visibleProjectIds.has(selectedProject.id)}
              onSelectContractor={search.onSelectContractor}
              onClose={() => {
                selectRoad(null);
                panels.setSidePanelCollapsed(true);
              }}
              collapsed={panels.sidePanelCollapsed}
              onCollapsedChange={panels.setSidePanelCollapsed}
            />
          ) : (
            <DossierPanels
              dossierProps={{
                ...dossier.panelProps,
                activeTenders,
                activeTendersScrapedAt,
                roads: dossier.panelProps.selectedContractor !== null && (
                  <RoadList
                    projects={model.areaProjects.filter(
                      (p) =>
                        p.contractor === dossier.panelProps.selectedContractor &&
                        !isQuarantinedFromStats(p, currentTodayIST),
                    )}
                    today={currentTodayIST}
                    onSelect={search.onSelectRoad}
                  />
                ),
              }}
              collapsed={panels.sidePanelCollapsed}
              onCollapsedChange={panels.setSidePanelCollapsed}
              mobileOpen={panels.isMobileDossierOpen}
              onMobileOpenChange={panels.setIsMobileDossierOpen}
            />
          )}
        </div>
        <div className="dashboard-top-bars">
          <DataProvenance
            meta={meta}
            projectGeometryCoverage={model.projectGeometryCoverage}
            className="border-t border-border-muted bg-surface"
          />
        </div>
      </main>
    </div>
  );
}

interface SearchNavigationOptions {
  selectRoad: (projectId: string | null) => void;
  setFilters: Dispatch<SetStateAction<FilterState>>;
  showContractor: (name: string) => void;
  revealDossier: (onPhone: boolean) => void;
}

/** Search acts rather than filters (decisions.md D-6): pick a road, a contractor, or a place. */
function useSearchNavigation({ selectRoad, setFilters, showContractor, revealDossier }: SearchNavigationOptions) {
  const [placeTarget, setPlaceTarget] = useState<PlaceTarget | null>(null);

  const onSelectRoad = useCallback(
    (projectId: string) => {
      setPlaceTarget(null);
      selectRoad(projectId);
    },
    [selectRoad]
  );

  const onSelectContractor = useCallback(
    (name: string) => {
      setPlaceTarget(null);
      selectRoad(null);
      setFilters((prev) => ({ ...prev, ward: null, contractor: name }));
      showContractor(name);
      revealDossier(window.matchMedia("(max-width: 767px)").matches);
    },
    [selectRoad, setFilters, showContractor, revealDossier]
  );

  const onSelectPlace = useCallback((place: PlaceResult) => {
    const { lat, lng, name, extent } = place;
    setPlaceTarget({ lat, lng, label: name, ...(extent ? { extent } : {}) });
  }, []);

  const clearPlaceTarget = useCallback(() => setPlaceTarget(null), []);

  return { placeTarget, clearPlaceTarget, onSelectRoad, onSelectContractor, onSelectPlace };
}

/** Hangs from the map's top edge: hides the stats, filter, and data bars so the map fills the view. */
function TopBarsToggle({ collapsed, onToggle, summary }: { collapsed: boolean; onToggle: () => void; summary: string }) {
  // Centred by a flex wrapper, not a translate: .pressable:active sets translate, which would move it mid-click.
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-1100 flex justify-center">
      <button
        type="button"
        aria-controls="dashboard-top-bars"
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Show stats and filters" : "Hide stats and filters"}
        title={collapsed ? "Show stats and filters" : "Hide stats and filters for a full map"}
        onClick={onToggle}
        className="pressable pointer-events-auto inline-flex min-h-9 items-center gap-1.5 border border-t-0 border-border bg-surface px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary shadow-ledger transition-colors hover:border-civic hover:text-civic"
      >
        {collapsed ? (
          <span>
            Show stats &amp; filters<span className="hidden font-semibold text-text-muted sm:inline"> · {summary}</span>
          </span>
        ) : (
          <span>Full map</span>
        )}
        <svg
          className={`h-3.5 w-3.5 text-civic transition-transform ${collapsed ? "rotate-180" : ""}`}
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
        </svg>
      </button>
    </div>
  );
}

function MapSection(props: MumbaiMapProps) {
  return (
    <section
      className="dashboard-map-section relative h-[clamp(400px,50dvh,540px)] flex-none border-b border-border md:h-auto md:min-h-0 md:flex-1 md:border-b-0"
      aria-label="Mumbai road disruption map"
    >
      <ErrorBoundary fallback={(retry) => <MapPlaceholder label="The map failed to load" onRetry={retry} />}>
        <MumbaiMap {...props} />
      </ErrorBoundary>
      <noscript>
        <div className="absolute inset-0 z-map flex items-center justify-center bg-paper p-4 text-center text-sm font-medium text-text-secondary">
          The map needs JavaScript. The statistics and contractor dossiers on this page do not.
        </div>
      </noscript>
    </section>
  );
}

/** One road selection, backed by ?road= so it can be shared and survives reloads. */
function useRoadSelection(
  projectById: Map<string, DashboardProject>,
  onRoadSelected: () => void,
  roadIdAliases: Readonly<Record<string, string>>,
  deletedRoadIds: readonly string[]
) {
  const [requestedRoadId, setRequestedRoadId] = useState<string | null>(null);
  const selectedProject = requestedRoadId ? projectById.get(requestedRoadId) ?? null : null;

  const selectRoad = useCallback(
    (projectId: string | null) => {
      setRequestedRoadId(projectId);
      writeRoadParam(projectId);
      if (projectId) onRoadSelected();
    },
    [onRoadSelected]
  );

  const handleRoadParam = useCallback(
    (roadId: string | null) => {
      if (!roadId) {
        setRequestedRoadId(null);
        return;
      }

      // Links shared under an earlier id resolve to the road's permanent id.
      const resolvedId = projectById.has(roadId) ? roadId : roadIdAliases[roadId] ?? roadId;
      if (deletedRoadIds.includes(resolvedId)) {
        window.location.replace(`/deleted#${encodeURIComponent(resolvedId)}`);
        return;
      }
      // A ?road= that names no listed project (unknown, or Deleted before tracking) is dropped.
      if (!projectById.has(resolvedId)) {
        writeRoadParam(null);
        setRequestedRoadId(null);
        return;
      }

      if (resolvedId !== roadId) writeRoadParam(resolvedId);
      setRequestedRoadId(resolvedId);
      onRoadSelected();
    },
    [projectById, roadIdAliases, deletedRoadIds, onRoadSelected]
  );

  return { selectedProject, selectRoad, handleRoadParam };
}

function useDossierState(dossiers: ContractorDossier[]) {
  const [activeTab, setActiveTab] = useState<DossierTab>("contractors");
  const [selectedContractor, setSelectedContractor] = useState<string | null>(null);
  const [showAllContractors, setShowAllContractors] = useState(false);
  const [contractorSort, setContractorSort] = useState<DossierSort>("overdue");
  const sortedContractors = useMemo(() => sortDossiers(dossiers, contractorSort), [dossiers, contractorSort]);

  const showContractor = useCallback((name: string) => {
    setActiveTab("contractors");
    setSelectedContractor(name);
    setShowAllContractors(false);
  }, []);

  return {
    showContractor,
    panelProps: {
      activeTab,
      onActiveTabChange: setActiveTab,
      sortedContractors,
      selectedContractor,
      showAllContractors,
      contractorSort,
      onContractorSortChange: setContractorSort,
      onContractorSelect: setSelectedContractor,
      onShowAllContractorsChange: setShowAllContractors,
    },
  };
}

/** Contractor and tender dossiers: a collapsible side panel on desktop, a bottom sheet on phones. */
function DossierPanels({
  dossierProps,
  collapsed,
  onCollapsedChange,
  mobileOpen,
  onMobileOpenChange,
}: {
  dossierProps: Omit<DossierPanelProps, "idPrefix" | "className">;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <SidePanelShell
        panelId="desktop-dossier-panel"
        label="contractors and tenders panel"
        reopenLabel={null}
        collapsed={collapsed}
        onCollapsedChange={onCollapsedChange}
      >
        <DossierPanel idPrefix="desktop" className="flex h-full" {...dossierProps} />
      </SidePanelShell>
      <MobileDossierSheet
        open={mobileOpen}
        onOpenChange={onMobileOpenChange}
      >
        <DossierPanel idPrefix="mobile" className="flex min-h-0 flex-1" {...dossierProps} />
      </MobileDossierSheet>
    </>
  );
}

/** The same details render as a bottom sheet on phones and in the collapsible side panel on desktop. */
function RoadDetailPanels({
  project,
  meta,
  currentTodayIST,
  notInFilterView,
  onSelectContractor,
  onClose,
  collapsed,
  onCollapsedChange,
}: {
  project: DashboardProject;
  meta: Meta;
  currentTodayIST: string;
  notInFilterView: boolean;
  onSelectContractor: (name: string) => void;
  onClose: () => void;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}) {
  const detail = (
    <RoadDetailPanel
      project={project}
      meta={meta}
      disruptionStatus={deriveDisruption(project, currentTodayIST)}
      daysOverdue={daysOverdue(project, currentTodayIST)}
      currentTodayIST={currentTodayIST}
      onClose={onClose}
      onSelectContractor={onSelectContractor}
      notInFilterView={notInFilterView}
    />
  );

  return (
    <>
      <PhoneSheet label="Road details" onClose={onClose}>{detail}</PhoneSheet>
      <SidePanelShell
        panelId="desktop-road-detail-panel"
        label="road details panel"
        reopenLabel="Road details"
        collapsed={collapsed}
        onCollapsedChange={onCollapsedChange}
      >
        {detail}
      </SidePanelShell>
    </>
  );
}

function useDashboardModel(projects: DashboardProject[], filters: FilterState, currentTodayIST: string) {
  const filteredProjects = useMemo(
    () => applyFilters(projects, filters, currentTodayIST),
    [projects, filters, currentTodayIST],
  );

  // Dossiers follow "area filters scope, status filters don't" (decisions.md D-7).
  const { ward, contractor } = filters;
  const areaProjects = useMemo(
    () => applyFilters(projects, { ...DEFAULT_FILTERS, ward, contractor }, currentTodayIST),
    [projects, ward, contractor, currentTodayIST],
  );
  const dossiers = useMemo(() => computeDossiers(areaProjects, currentTodayIST), [areaProjects, currentTodayIST]);

  const statsBarPayload = useMemo(() => {
    const stats = computeStats(filteredProjects, currentTodayIST);
    return {
      coverage: formatCoverage(stats),
      totalProjects: stats.total_projects,
      overdueCount: stats.overdue_count,
      awaitingCloseoutCount: stats.awaiting_closeout_count,
      neglectedCount: stats.neglected_count,
      notStartedPastDeadlineCount: stats.not_started_past_deadline_count,
      activeCount: stats.active_count,
      completedCount: stats.completed_count,
      disruptedKm: formatDisruptedKm(stats),
      // "Contractors currently in view" counts the fully filtered set, unlike the dossier list.
      contractors: new Set(filteredProjects.map((project) => project.contractor).filter(Boolean)).size,
    };
  }, [filteredProjects, currentTodayIST]);

  const derivedLists = useMemo(
    () => ({
      projectById: new Map(projects.map((project) => [project.id, project])),
      wardList: uniqueSorted(projects.map((project) => project.ward)),
      contractorNames: uniqueSorted(projects.map((project) => project.contractor)),
      projectGeometryCoverage:
        projects.length === 0 ? null : projects.filter((project) => project.hasGeometry).length / projects.length,
    }),
    [projects],
  );

  const monsoonMissedCount = useMemo(
    () => projects.filter((project) => missedMonsoonDeadline(project, currentTodayIST)).length,
    [projects, currentTodayIST],
  );

  const visibleProjectIds = useMemo(() => new Set(filteredProjects.map((project) => project.id)), [filteredProjects]);

  return {
    filteredProjects,
    areaProjects,
    dossiers,
    statsBarPayload,
    monsoonMissedCount,
    visibleProjectIds,
    ...derivedLists,
  };
}

function DashboardHeader({
  scrapedAt,
  onExport,
  onOpen,
}: {
  scrapedAt: string;
  onExport: () => void;
  onOpen: (tab: DossierTab) => void;
}) {
  const now = useFeedTime();
  const stale = now !== null && isTimestampStale(scrapedAt, now);
  return (
    <header className="dashboard-header border-b border-border bg-surface px-3 py-2 md:px-5">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-extrabold leading-tight tracking-tight md:text-xl">
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect width="28" height="28" rx="7" fill="currentColor" className="text-civic" />
            <path d="M6 22 11 6M22 22 17 6M14 7v3m0 3v4" stroke="var(--surface)" strokeWidth="1.8" />
          </svg>
          Mumbai Roads Monitor
        </h1>
        <p className="mt-1 text-[11px] text-text-muted sm:text-xs">
          Last refreshed <b className="font-medium text-text-secondary">{formatTimestampIST(scrapedAt)}</b>
          {stale && <strong className="text-accent-red"> · Refresh delayed</strong>}
        </p>
      </div>
      <nav aria-label="Dashboard">
        <button onClick={() => onOpen("contractors")}>Contractors</button>
        <button onClick={() => onOpen("tenders")}>Tenders</button>
        <AboutPanel />
        <Link href="/methodology">Methodology</Link>
      </nav>
      <div className="dashboard-tools">
        <a
          href="https://github.com/tanayjain14/mumbairoads.info"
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
    </header>
  );
}

function PhoneSheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const phone = window.matchMedia("(max-width: 767px)");
    const sync = () => (phone.matches ? dialog.showModal() : dialog.close());
    sync();
    phone.addEventListener("change", sync);
    return () => {
      phone.removeEventListener("change", sync);
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="bg-transparent text-text-primary backdrop:bg-black/25 md:hidden"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

function MobileDossierSheet({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <PhoneSheet label="Contractors and tenders" onClose={() => onOpenChange(false)}>
      <div
        id="mobile-dossier-panel"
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
    </PhoneSheet>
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

/** Top bars (stats, filters, data) collapse for a full map; persisted like the side panel. */
function useTopBarsCollapsed() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(document.documentElement.classList.contains(TOP_BARS_COLLAPSED_CLASS));
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      document.documentElement.classList.toggle(TOP_BARS_COLLAPSED_CLASS, next);
      try {
        window.localStorage.setItem(TOP_BARS_COLLAPSED_KEY, next ? "true" : "false");
      } catch {
        // The visible state still applies if storage is unavailable.
      }
      return next;
    });
  }, []);

  return { collapsed, toggle };
}

/** Desktop side-panel collapse (persisted) and the phone dossier sheet. */
function usePanelVisibility() {
  const [sidePanelCollapsed, setCollapsedState] = useState(true);
  const [isMobileDossierOpen, setIsMobileDossierOpen] = useState(false);

  useEffect(() => {
    setCollapsedState(document.documentElement.classList.contains(SIDE_PANEL_COLLAPSED_CLASS));
  }, []);

  const setSidePanelCollapsed = useCallback((next: boolean) => {
    setCollapsedState(next);
    document.documentElement.classList.toggle(SIDE_PANEL_COLLAPSED_CLASS, next);
    try {
      window.localStorage.setItem(SIDE_PANEL_COLLAPSED_KEY, next ? "true" : "false");
    } catch {
      // The visible state still applies if storage is unavailable.
    }
  }, []);

  const revealRoad = useCallback(() => {
    setIsMobileDossierOpen(false);
    setSidePanelCollapsed(false);
  }, [setSidePanelCollapsed]);

  const revealDossier = useCallback(
    (onPhone: boolean) => {
      setSidePanelCollapsed(false);
      setIsMobileDossierOpen(onPhone);
    },
    [setSidePanelCollapsed]
  );

  return {
    sidePanelCollapsed,
    setSidePanelCollapsed,
    isMobileDossierOpen,
    setIsMobileDossierOpen,
    revealRoad,
    revealDossier,
  };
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
