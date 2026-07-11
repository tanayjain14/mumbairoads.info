"use client";

import { Suspense, useState, useCallback, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import StatsBar from "@/components/StatsBar";
import SearchFilterBar from "@/components/SearchFilterBar";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import TenderPanel from "@/components/TenderPanel";
import DataProvenance from "@/components/DataProvenance";
import ContractorPanel from "@/components/ContractorPanel";
import SidePanelShell from "@/components/SidePanelShell";
import ThemeToggle from "@/components/ThemeToggle";
import AboutPanel from "@/components/AboutPanel";
import { computeDossiers, computeStats } from "@/lib/data/aggregate";
import { projectsToCsv } from "@/lib/data/csv";
import { daysOverdue, deriveDisruption, missedMonsoonDeadline, todayIST } from "@/lib/data/derive";
import { applyFilters } from "@/lib/data/filter";
import { loadDashboardData } from "@/lib/data/load";
import { formatTimestampIST } from "@/lib/format";
import type { ActiveTender, ContractorDossier, DisruptionStatus, FilterState, Meta, Project, Tender } from "@/lib/data/types";
import type { ContractorSort } from "@/components/ContractorPanel";
import type { PlaceResult, PlaceTarget } from "@/lib/search/geocode";

// Dynamic import with SSR disabled - required for Leaflet
const MumbaiMap = dynamic(() => import("@/components/Map/MumbaiMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-paper">
      <div className="border border-border bg-surface px-5 py-4 text-center shadow-ledger">
        <div className="mx-auto h-2 w-24 animate-pulse bg-civic" />
        <div className="mt-3 text-sm font-medium text-text-secondary">Loading map</div>
      </div>
    </div>
  ),
});

type SidePanelTab = "contractors" | "tenders";

const SIDE_PANEL_COLLAPSED_KEY = "sidePanelCollapsed";

const sidePanelInitScript = `
(function () {
  try {
    var stored = window.localStorage.getItem("${SIDE_PANEL_COLLAPSED_KEY}");
    var root = document.documentElement;
    if (stored === "true") {
      root.classList.add("side-panel-collapsed");
      return;
    }
    root.classList.remove("side-panel-collapsed");
    if (stored && stored !== "false") {
      window.localStorage.removeItem("${SIDE_PANEL_COLLAPSED_KEY}");
    }
  } catch (_) {
    document.documentElement.classList.remove("side-panel-collapsed");
  }
})();
`;

const sidePanelHydrationStyle = `
@media (min-width: 768px) {
  html.side-panel-collapsed .side-panel-collapsible-shell {
    transform: translateX(100%);
  }
}
`;

const defaultFilters: FilterState = {
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
};

function DashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [activeTenders, setActiveTenders] = useState<ActiveTender[]>([]);
  const [activeTendersScrapedAt, setActiveTendersScrapedAt] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [currentTodayIST, setCurrentTodayIST] = useState(() => todayIST());
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedContractor, setSelectedContractor] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SidePanelTab>("contractors");
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [showAllContractors, setShowAllContractors] = useState(false);
  const [contractorSort, setContractorSort] = useState<ContractorSort>("overdue");
  const [isMobileDossierOpen, setIsMobileDossierOpen] = useState(false);
  const [sidePanelCollapsed, setSidePanelCollapsedState] = useState(false);
  const [placeTarget, setPlaceTarget] = useState<PlaceTarget | null>(null);
  const loadControllerRef = useRef<AbortController | null>(null);

  const runLoad = useCallback(() => {
    loadControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;

    setLoading(true);
    setDataError(null);

    loadDashboardData({ signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setProjects(data.projects);
        setMeta(data.meta);
        setTenders(data.tenders);
        setActiveTenders(data.activeTenders);
        setActiveTendersScrapedAt(data.activeTendersScrapedAt);
        setDataError(null);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setDataError(err instanceof Error ? err.message : "Failed to load dashboard data");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
  }, []);

  useEffect(() => {
    runLoad();
    return () => loadControllerRef.current?.abort();
  }, [runLoad]);

  // One automatic re-attempt whenever the browser regains connectivity mid-error.
  useEffect(() => {
    if (!dataError) return;
    const handleOnline = () => runLoad();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [dataError, runLoad]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTodayIST(todayIST());
    }, 60 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  const filteredProjects = useMemo(
    () => applyFilters(projects, filters, currentTodayIST),
    [projects, filters, currentTodayIST]
  );

  const { ward, contractor } = filters;
  const dossierProjects = useMemo(() => {
    const dossierFilters: FilterState = {
      disruptions: [],
      ward,
      contractor,
      monsoonMissed: false,
    };

    return applyFilters(projects, dossierFilters, currentTodayIST);
  }, [projects, ward, contractor, currentTodayIST]);

  const stats = useMemo(
    () => computeStats(filteredProjects, currentTodayIST),
    [filteredProjects, currentTodayIST]
  );

  const contractors = useMemo(
    () => computeDossiers(dossierProjects, tenders, currentTodayIST),
    [dossierProjects, tenders, currentTodayIST]
  );

  // The KPI reports contractors "currently in view", so it counts distinct
  // contractors across the fully filtered projects (status filters included),
  // unlike the dossier list which stays on the area-only scope.
  const filteredContractorCount = useMemo(
    () => new Set(filteredProjects.map((project) => project.contractor)).size,
    [filteredProjects]
  );

  const projectGeometryCoverage = useMemo(() => {
    const listed = projects.filter((project) => project.status !== "Deleted");
    if (listed.length === 0) return null;
    return listed.filter((project) => project.hasGeometry).length / listed.length;
  }, [projects]);

  // Build from non-Deleted projects only: this is the single choke point every
  // selection path resolves through, so a ?road= deep link to a Deleted project
  // never opens a panel and the reconciliation effect below clears the id.
  const projectById = useMemo(() => {
    return new Map(
      projects
        .filter((project) => project.status !== "Deleted")
        .map((project) => [project.id, project])
    );
  }, [projects]);

  const selectedProject = selectedProjectId ? projectById.get(selectedProjectId) ?? null : null;

  // A road stays selectable and on the map even when filters exclude it; the
  // detail panel notes the mismatch rather than the panel closing on filter change.
  const selectedInFilterView = useMemo(() => {
    if (!selectedProject) return true;
    return applyFilters([selectedProject], filters, currentTodayIST).length > 0;
  }, [selectedProject, filters, currentTodayIST]);

  const selectedProjectTenders = useMemo(() => {
    if (!selectedProject) return [];
    return tenders.filter((tender) => tender.contractor === selectedProject.contractor);
  }, [selectedProject, tenders]);

  const wardList = useMemo(() => {
    return Array.from(
      new Set(projects.filter((project) => project.status !== "Deleted" && project.ward).map((project) => project.ward!))
    ).sort();
  }, [projects]);

  const contractorNames = useMemo(() => {
    return Array.from(
      new Set(projects.filter((project) => project.status !== "Deleted").map((project) => project.contractor))
    ).sort();
  }, [projects]);

  const monsoonMissedCount = useMemo(() => {
    return projects.filter(
      (project) => project.status !== "Deleted" && missedMonsoonDeadline(project, currentTodayIST)
    ).length;
  }, [projects, currentTodayIST]);

  const handleFilterChange = useCallback((newFilters: FilterState) => {
    setFilters(newFilters);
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
    const csv = projectsToCsv(filteredProjects, currentTodayIST);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mumbai-road-projects-${currentTodayIST}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [filteredProjects, currentTodayIST]);

  const statsBarPayload = useMemo(() => {
    return {
      totalProjects: stats.total_projects,
      overdueCount: stats.overdue_count,
      awaitingCloseoutCount: stats.awaiting_closeout_count,
      neglectedCount: stats.neglected_count,
      activeCount: stats.active_count,
      completedCount: stats.completed_count,
      disruptedKm: `${stats.total_disrupted_km.toFixed(1)} km`,
      contractors: filteredContractorCount,
    };
  }, [stats, filteredContractorCount]);

  useEffect(() => {
    setSidePanelCollapsedState(document.documentElement.classList.contains("side-panel-collapsed"));
  }, []);

  const setSidePanelCollapsed = useCallback((collapsed: boolean) => {
    setSidePanelCollapsedState(collapsed);
    document.documentElement.classList.toggle("side-panel-collapsed", collapsed);

    try {
      window.localStorage.setItem(SIDE_PANEL_COLLAPSED_KEY, collapsed ? "true" : "false");
    } catch {
      // The visible state still applies if storage is unavailable.
    }
  }, []);

  // Selection is URL-backed: writing ?road= drives the sync effect below, which
  // keeps browser back/forward in step with the selection. Replace, never push.
  const syncRoadParam = useCallback((projectId: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (projectId) {
      params.set("road", projectId);
    } else {
      params.delete("road");
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [router, pathname, searchParams]);

  const handleProjectSelect = useCallback((projectId: string | null) => {
    syncRoadParam(projectId);
    if (projectId) {
      setIsMobileDossierOpen(false);
      setSidePanelCollapsed(false);
    }
  }, [syncRoadParam, setSidePanelCollapsed]);

  const handleSearchRoadSelect = useCallback((projectId: string) => {
    setPlaceTarget(null);
    handleProjectSelect(projectId);
  }, [handleProjectSelect]);

  const handleSearchContractorSelect = useCallback((name: string) => {
    setPlaceTarget(null);
    syncRoadParam(null);
    setFilters((prev) => ({ ...prev, ward: null, contractor: name }));
    setActiveTab("contractors");
    setSelectedContractor(name);
    setShowAllContractors(false);
    setSidePanelCollapsed(false);

    if (isMobileDossierViewport()) {
      setIsMobileDossierOpen(true);
    }
  }, [setSidePanelCollapsed, syncRoadParam]);

  const handleSearchPlaceSelect = useCallback((place: PlaceResult) => {
    setPlaceTarget({
      lat: place.lat,
      lng: place.lng,
      label: place.name,
      ...(place.extent ? { extent: place.extent } : {}),
    });
  }, []);

  // Single source of truth for the selection: the ?road= param, validated
  // against loaded non-Deleted projects. Handles deep links, back/forward, and
  // clears a selection whose project is no longer present after a data change.
  useEffect(() => {
    if (loading) return;
    const roadParam = searchParams.get("road");
    const nextId = roadParam && projectById.has(roadParam) ? roadParam : null;
    setSelectedProjectId((current) => (current === nextId ? current : nextId));
  }, [loading, searchParams, projectById]);

  const sortedContractors = useMemo(() => {
    const sorted = [...contractors];
    switch (contractorSort) {
      case "overdue":
        sorted.sort((a, b) => b.overdue_projects - a.overdue_projects || b.avg_days_overdue - a.avg_days_overdue);
        break;
      case "overdueShare":
        sorted.sort(
          (a, b) =>
            compareOverdueShare(a.overdue_share, b.overdue_share) ||
            b.overdue_projects - a.overdue_projects ||
            a.name.localeCompare(b.name)
        );
        break;
      case "projects":
        sorted.sort((a, b) => b.total_projects - a.total_projects);
        break;
      case "volume":
        sorted.sort((a, b) => b.total_length_km - a.total_length_km);
        break;
    }
    return sorted;
  }, [contractors, contractorSort]);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: sidePanelHydrationStyle }} />
      <script dangerouslySetInnerHTML={{ __html: sidePanelInitScript }} />
      <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-background text-text-primary md:h-[100dvh] md:overflow-hidden">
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
              Last refreshed{" "}
              <span className="font-medium text-text-secondary">{formatTimestampIST(meta?.scrapedAt)}</span>
            </span>
            <a
              href="https://github.com/tanayjain14/mumbai-roads-monitor"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View source on GitHub"
              title="View source on GitHub"
              className="pressable inline-flex h-11 w-11 shrink-0 items-center justify-center border border-border bg-surface-elevated text-text-secondary transition-colors hover:border-civic hover:text-civic"
            >
              <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.52 2.87 8.36 6.84 9.72.5.1.68-.22.68-.5 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.32 9.32 0 0 1 12 6.48c.85 0 1.7.12 2.5.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.38-.01 2.49-.01 2.83 0 .28.18.6.69.5A10.08 10.08 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z" />
              </svg>
            </a>
            <ThemeToggle />
            <button
              onClick={handleExport}
              disabled={loading || !!dataError}
              className="pressable min-h-11 border border-border bg-surface-elevated px-3 py-2 text-sm font-semibold text-text-primary shadow-ledger transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
            >
              <span className="sm:hidden">CSV</span>
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <DashboardState label="Loading dashboard data" />
      ) : dataError ? (
        <DashboardState label="Data files could not be loaded" detail={dataError} onRetry={runLoad} />
      ) : (
        <main className="flex min-h-0 flex-1 flex-col">
          <StatsBar
            stats={statsBarPayload}
            activeDisruptions={filters.disruptions}
            onDisruptionToggle={handleDisruptionToggle}
          />

          <SearchFilterBar
            projects={projects}
            wards={wardList}
            contractors={contractorNames}
            filters={filters}
            onFilterChange={handleFilterChange}
            currentTodayIST={currentTodayIST}
            onSelectRoad={handleSearchRoadSelect}
            onSelectContractor={handleSearchContractorSelect}
            onSelectPlace={handleSearchPlaceSelect}
            monsoonMissedCount={monsoonMissedCount}
          />

          <DataProvenance
            meta={meta}
            projectGeometryCoverage={projectGeometryCoverage}
            className="border-b border-border-muted bg-surface"
          />

          <div className="relative flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
            <section className="relative h-[360px] flex-none border-b-2 border-border md:h-auto md:min-h-0 md:flex-1 md:border-b-0" aria-label="Mumbai road disruption map">
              <MumbaiMap
                onProjectSelect={handleProjectSelect}
                filters={filters}
                projects={projects}
                projectById={projectById}
                currentTodayIST={currentTodayIST}
                selectedProjectId={selectedProjectId}
                placeTarget={placeTarget}
                onPlaceTargetDismiss={() => setPlaceTarget(null)}
              />
            </section>

            {selectedProject ? (
              <>
                <div className="md:hidden">
                  <RoadDetailPanel
                    project={selectedProject}
                    linkedTenders={selectedProjectTenders}
                    disruptionStatus={deriveDisruption(selectedProject, currentTodayIST)}
                    daysOverdue={daysOverdue(selectedProject, currentTodayIST)}
                    currentTodayIST={currentTodayIST}
                    onClose={() => handleProjectSelect(null)}
                    notInFilterView={!selectedInFilterView}
                  />
                </div>
                <SidePanelShell
                  panelId="desktop-road-detail-panel"
                  label="road details panel"
                  reopenLabel="Road details"
                  collapsed={sidePanelCollapsed}
                  onCollapsedChange={setSidePanelCollapsed}
                >
                  <RoadDetailPanel
                    project={selectedProject}
                    linkedTenders={selectedProjectTenders}
                    disruptionStatus={deriveDisruption(selectedProject, currentTodayIST)}
                    daysOverdue={daysOverdue(selectedProject, currentTodayIST)}
                    currentTodayIST={currentTodayIST}
                    onClose={() => handleProjectSelect(null)}
                    notInFilterView={!selectedInFilterView}
                  />
                </SidePanelShell>
              </>
            ) : (
              <SidePanelShell
                panelId="desktop-dossier-panel"
                label="contractors and tenders panel"
                reopenLabel="Contractors & tenders"
                collapsed={sidePanelCollapsed}
                onCollapsedChange={setSidePanelCollapsed}
              >
                <DossierPanel
                  idPrefix="desktop"
                  className="flex h-full"
                  activeTab={activeTab}
                  onActiveTabChange={setActiveTab}
                  sortedContractors={sortedContractors}
                  selectedContractor={selectedContractor}
                  showAllContractors={showAllContractors}
                  contractorSort={contractorSort}
                  onContractorSortChange={setContractorSort}
                  onContractorSelect={setSelectedContractor}
                  onShowAllContractorsChange={setShowAllContractors}
                  activeTenders={activeTenders}
                  activeTendersScrapedAt={activeTendersScrapedAt}
                />
              </SidePanelShell>
            )}

            {!selectedProject && (
              <div className="border-t border-border bg-surface px-4 py-3 md:hidden">
                <button
                  type="button"
                  aria-expanded={isMobileDossierOpen}
                  aria-controls="mobile-dossier-panel"
                  onClick={() => setIsMobileDossierOpen(true)}
                  className="pressable flex min-h-11 w-full items-center justify-between border border-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-text-primary shadow-ledger"
                >
                  <span>Contractors and tenders</span>
                  <span className="text-civic">{sortedContractors.length.toLocaleString("en-IN")}</span>
                </button>
              </div>
            )}

            {!selectedProject && isMobileDossierOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close dossier panel"
                  className="fixed inset-0 z-backdrop bg-text-primary/25 md:hidden"
                  onClick={() => setIsMobileDossierOpen(false)}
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
                        onClick={() => setIsMobileDossierOpen(false)}
                        className="min-h-11 px-3 text-sm font-semibold text-civic"
                      >
                        Close
                      </button>
                    </div>
                    <DossierPanel
                      idPrefix="mobile"
                      className="flex min-h-0 flex-1"
                      activeTab={activeTab}
                      onActiveTabChange={setActiveTab}
                      sortedContractors={sortedContractors}
                      selectedContractor={selectedContractor}
                      showAllContractors={showAllContractors}
                      contractorSort={contractorSort}
                      onContractorSortChange={setContractorSort}
                      onContractorSelect={setSelectedContractor}
                      onShowAllContractorsChange={setShowAllContractors}
                      activeTenders={activeTenders}
                      activeTendersScrapedAt={activeTendersScrapedAt}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      )}
      </div>
    </>
  );
}

export default function Dashboard() {
  // useSearchParams must sit under Suspense so the route stays statically renderable.
  return (
    <Suspense fallback={null}>
      <DashboardContent />
    </Suspense>
  );
}

function DossierPanel({
  idPrefix,
  className,
  activeTab,
  onActiveTabChange,
  sortedContractors,
  selectedContractor,
  showAllContractors,
  contractorSort,
  onContractorSortChange,
  onContractorSelect,
  onShowAllContractorsChange,
  activeTenders,
  activeTendersScrapedAt,
}: {
  idPrefix: string;
  className: string;
  activeTab: SidePanelTab;
  onActiveTabChange: (tab: SidePanelTab) => void;
  sortedContractors: ContractorDossier[];
  selectedContractor: string | null;
  showAllContractors: boolean;
  contractorSort: ContractorSort;
  onContractorSortChange: (sort: ContractorSort) => void;
  onContractorSelect: (name: string | null) => void;
  onShowAllContractorsChange: (show: boolean) => void;
  activeTenders: ActiveTender[];
  activeTendersScrapedAt: string | null;
}) {
  const contractorTabId = `${idPrefix}-tab-contractors`;
  const tenderTabId = `${idPrefix}-tab-tenders`;
  const contractorPanelId = `${idPrefix}-tabpanel-contractors`;
  const tenderPanelId = `${idPrefix}-tabpanel-tenders`;

  return (
    <aside className={`w-full flex-col overflow-hidden border-border bg-surface md:w-96 md:border-l-2 ${className}`}>
      <div className="grid grid-cols-2 border-b-2 border-border bg-paper" role="tablist" aria-label="Dossier sections">
        <button
          role="tab"
          id={contractorTabId}
          aria-selected={activeTab === "contractors"}
          aria-controls={contractorPanelId}
          className={`min-h-12 border-r border-border px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "contractors"
              ? "tab-active-shadow bg-surface-elevated text-civic"
              : "text-text-muted hover:bg-surface hover:text-text-secondary"
          }`}
          onClick={() => onActiveTabChange("contractors")}
        >
          Contractors
        </button>
        <button
          role="tab"
          id={tenderTabId}
          aria-selected={activeTab === "tenders"}
          aria-controls={tenderPanelId}
          className={`min-h-12 px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "tenders"
              ? "tab-active-shadow bg-surface-elevated text-civic"
              : "text-text-muted hover:bg-surface hover:text-text-secondary"
          }`}
          onClick={() => onActiveTabChange("tenders")}
        >
          Tenders
        </button>
      </div>

      {activeTab === "contractors" ? (
        <ContractorPanel
          panelId={contractorPanelId}
          labelledBy={contractorTabId}
          sortedContractors={sortedContractors}
          selectedContractor={selectedContractor}
          showAllContractors={showAllContractors}
          contractorSort={contractorSort}
          onContractorSortChange={onContractorSortChange}
          onContractorSelect={onContractorSelect}
          onShowAllContractorsChange={onShowAllContractorsChange}
        />
      ) : (
        <div role="tabpanel" id={tenderPanelId} aria-labelledby={tenderTabId} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <TenderPanel tenders={activeTenders} scrapedAt={activeTendersScrapedAt} />
        </div>
      )}
    </aside>
  );
}

function compareOverdueShare(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

function isMobileDossierViewport(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

function DashboardState({ label, detail, onRetry }: { label: string; detail?: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center bg-background px-4">
      <div className="max-w-md border border-border bg-surface-elevated p-6 text-center shadow-ledger">
        <div className="font-semibold text-text-secondary">{label}</div>
        {detail && <div className="text-text-muted text-sm mt-2">{detail}</div>}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="pressable mt-4 min-h-11 border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-primary shadow-ledger transition-colors hover:bg-paper"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
