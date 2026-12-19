"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AboutPanel from "@/components/AboutPanel";
import DataProvenance from "@/components/DataProvenance";
import DossierPanel, { type DossierPanelProps, type DossierTab } from "@/components/DossierPanel";
import ErrorBoundary from "@/components/ErrorBoundary";
import type { MumbaiMapProps } from "@/components/Map/MumbaiMap";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import SearchFilterBar from "@/components/SearchFilterBar";
import SidePanelShell from "@/components/SidePanelShell";
import StatsBar from "@/components/StatsBar";
import ThemeToggle from "@/components/ThemeToggle";
import { computeDossiers, computeStats, sortDossiers, type DossierSort } from "@/lib/data/aggregate";
import { projectsToCsv } from "@/lib/data/csv";
import { daysOverdue, deriveDisruption, missedMonsoonDeadline, todayIST } from "@/lib/data/derive";
import { applyFilters, isFilterActive, toggleDisruption } from "@/lib/data/filter";
import type { ActiveTender, ContractorDossier, DisruptionStatus, FilterState, Meta, Project } from "@/lib/data/types";
import { formatTimestampIST } from "@/lib/format";
import type { PlaceResult, PlaceTarget } from "@/lib/search/geocode";
import { SIDE_PANEL_COLLAPSED_CLASS, SIDE_PANEL_COLLAPSED_KEY } from "@/lib/side-panel";
import { TOP_BARS_COLLAPSED_CLASS, TOP_BARS_COLLAPSED_KEY } from "@/lib/top-bars";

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
  const { projects, meta, activeTenders, activeTendersScrapedAt, renderedTodayIST, roadsUrl } = props;
  const { roadIdAliases = NO_ALIASES, deletedRoadIds = NO_IDS } = props;
  const currentTodayIST = useCurrentTodayIST(renderedTodayIST);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const panels = usePanelVisibility();
  const topBars = useTopBarsCollapsed();
  const model = useDashboardModel(projects, filters, currentTodayIST);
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

  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-background text-text-primary md:h-dvh md:overflow-hidden">
      <Suspense fallback={null}>
        <RoadParamSync onRoadParam={handleRoadParam} />
      </Suspense>

      <DashboardHeader scrapedAt={meta.scrapedAt} onExport={handleExport} />

      <main className="flex min-h-0 flex-1 flex-col">
        <div id="dashboard-top-bars" className="dashboard-top-bars">
          <StatsBar
            stats={model.statsBarPayload}
            activeDisruptions={filters.disruptions}
            onDisruptionToggle={handleDisruptionToggle}
          />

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

          <DataProvenance
            meta={meta}
            projectGeometryCoverage={model.projectGeometryCoverage}
            className="border-b border-border-muted bg-surface"
          />
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
          <TopBarsToggle
            collapsed={topBars.collapsed}
            onToggle={topBars.toggle}
            summary={`${model.statsBarPayload.overdueCount} overdue · ${model.statsBarPayload.disruptedKm} disrupted`}
          />
          <MapSection
            roadsUrl={roadsUrl}
            projectById={model.projectById}
            visibleProjectIds={model.visibleProjectIds}
            hasActiveFilters={isFilterActive(filters)}
            currentTodayIST={currentTodayIST}
            selectedProjectId={selectedProject?.id ?? null}
            onProjectSelect={selectRoad}
            placeTarget={search.placeTarget}
            onPlaceTargetDismiss={search.clearPlaceTarget}
          />

          {selectedProject ? (
            <RoadDetailPanels
              project={selectedProject}
              meta={meta}
              currentTodayIST={currentTodayIST}
              notInFilterView={!model.visibleProjectIds.has(selectedProject.id)}
              onClose={() => selectRoad(null)}
              collapsed={panels.sidePanelCollapsed}
              onCollapsedChange={panels.setSidePanelCollapsed}
            />
          ) : (
            <DossierPanels
              dossierProps={{ ...dossier.panelProps, activeTenders, activeTendersScrapedAt }}
              collapsed={panels.sidePanelCollapsed}
              onCollapsedChange={panels.setSidePanelCollapsed}
              mobileOpen={panels.isMobileDossierOpen}
              onMobileOpenChange={panels.setIsMobileDossierOpen}
            />
          )}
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
      className="dashboard-map-section relative h-[360px] flex-none border-b-2 border-border md:h-auto md:min-h-0 md:flex-1 md:border-b-0"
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
  projectById: Map<string, Project>,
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
        reopenLabel="Contractors & tenders"
        collapsed={collapsed}
        onCollapsedChange={onCollapsedChange}
      >
        <DossierPanel idPrefix="desktop" className="flex h-full" {...dossierProps} />
      </SidePanelShell>
      <MobileDossierSheet
        open={mobileOpen}
        onOpenChange={onMobileOpenChange}
        contractorCount={dossierProps.sortedContractors.length}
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
  onClose,
  collapsed,
  onCollapsedChange,
}: {
  project: Project;
  meta: Meta;
  currentTodayIST: string;
  notInFilterView: boolean;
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
      notInFilterView={notInFilterView}
    />
  );

  return (
    <>
      <div className="md:hidden">{detail}</div>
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
    const missingMap = filteredProjects.filter((project) => !project.hasGeometry).length;
    const missingDeadline = filteredProjects.filter((project) => !project.endDate).length;
    const excluded = filteredProjects.length - stats.total_projects;
    const missingProgress = filteredProjects.filter(
      (project) => project.status === "In Progress" && project.timeline?.pqcPercentProgress == null,
    ).length;
    return {
      coverage: [
        `${filteredProjects.length.toLocaleString("en-IN")} listed`,
        excluded && `${excluded} excluded from totals (conflicting dates)`,
        missingMap && `${missingMap} without a map location`,
        missingDeadline && `${missingDeadline} without a deadline`,
        missingProgress && `${missingProgress} in progress without a concrete %`,
      ].filter(Boolean).join(" · "),
      totalProjects: stats.total_projects,
      overdueCount: stats.overdue_count,
      awaitingCloseoutCount: stats.awaiting_closeout_count,
      neglectedCount: stats.neglected_count,
      notStartedPastDeadlineCount: stats.not_started_past_deadline_count,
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
            <h1 className="min-w-0 text-xl font-extrabold leading-none tracking-tight md:text-3xl md:leading-9">
              Mumbai Roads Monitor
            </h1>
            <AboutPanel />
            <Link
              href="/methodology"
              className="pressable inline-flex min-h-11 shrink-0 items-center border border-border bg-surface px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-text-secondary transition-colors hover:border-civic hover:text-civic"
            >
              Methodology
            </Link>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-sm text-text-muted sm:gap-3">
          <span className="hidden md:inline">
            Last refreshed <span className="font-medium text-text-secondary">{formatTimestampIST(scrapedAt)}</span>
          </span>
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
