"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import StatsBar from "@/components/StatsBar";
import SearchFilterBar from "@/components/SearchFilterBar";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import TenderPanel from "@/components/TenderPanel";
import DataProvenance from "@/components/DataProvenance";
import { computeDossiers, computeStats } from "@/lib/data/aggregate";
import { projectsToCsv } from "@/lib/data/csv";
import { daysOverdue, deriveDisruption, missedMonsoonDeadline, todayIST } from "@/lib/data/derive";
import { applyFilters } from "@/lib/data/filter";
import { loadDashboardData } from "@/lib/data/load";
import { formatCurrency, formatTimestampIST } from "@/lib/format";
import type { ContractorDossier, DisruptionStatus, FilterState, Meta, Project, Tender } from "@/lib/data/types";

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
type ContractorSort = "overdue" | "efficiency" | "projects" | "volume";

const defaultFilters: FilterState = {
  search: "",
  disruptions: [],
  ward: null,
  contractor: null,
  monsoonMissed: false,
};

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tenders, setTenders] = useState<Tender[]>([]);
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

  useEffect(() => {
    const controller = new AbortController();

    loadDashboardData({ signal: controller.signal })
      .then((data) => {
        setProjects(data.projects);
        setMeta(data.meta);
        setTenders(data.tenders);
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

    return () => controller.abort();
  }, []);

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

  const stats = useMemo(
    () => computeStats(filteredProjects, currentTodayIST),
    [filteredProjects, currentTodayIST]
  );

  const contractors = useMemo(
    () => computeDossiers(filteredProjects, tenders, currentTodayIST),
    [filteredProjects, tenders, currentTodayIST]
  );

  const projectById = useMemo(() => {
    return new Map(projects.map((project) => [project.id, project]));
  }, [projects]);

  const selectedProject = selectedProjectId ? projectById.get(selectedProjectId) ?? null : null;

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
      neglectedCount: stats.neglected_count,
      activeCount: stats.active_count,
      completedCount: stats.completed_count,
      disruptedKm: `${stats.total_disrupted_km.toFixed(1)} km`,
      contractors: contractors.length,
    };
  }, [stats, contractors.length]);

  const handleTenderContractorClick = useCallback((name: string) => {
    setActiveTab("contractors");
    setFilters((prev) => ({ ...prev, contractor: name }));
  }, []);

  const handleProjectSelect = useCallback((projectId: string | null) => {
    setSelectedProjectId(projectId);
    if (projectId) setIsMobileDossierOpen(false);
  }, []);

  const sortedContractors = useMemo(() => {
    const sorted = [...contractors];
    switch (contractorSort) {
      case "overdue":
        sorted.sort((a, b) => b.overdue_projects - a.overdue_projects || b.avg_days_overdue - a.avg_days_overdue);
        break;
      case "efficiency":
        sorted.sort((a, b) => a.efficiency_score - b.efficiency_score);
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
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-background text-text-primary md:h-[100dvh] md:overflow-hidden">
      <header className="border-b-2 border-border bg-surface px-3 py-2 md:px-6 md:py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-civic sm:block">
              Contractor accountability
            </div>
            <h1 className="text-xl font-extrabold leading-none tracking-tight sm:mt-1 md:text-3xl">
              Mumbai Roads Monitor
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-3 text-sm text-text-muted">
            <span className="hidden md:inline">
              Last refreshed{" "}
              <span className="font-medium text-text-secondary">{formatTimestampIST(meta?.scrapedAt)}</span>
            </span>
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
        <DashboardState label="Data files could not be loaded" detail={dataError} />
      ) : (
        <main className="flex min-h-0 flex-1 flex-col">
          <StatsBar
            stats={statsBarPayload}
            activeDisruptions={filters.disruptions}
            onDisruptionToggle={handleDisruptionToggle}
          />

          <SearchFilterBar
            wards={wardList}
            contractors={contractorNames}
            filters={filters}
            onFilterChange={handleFilterChange}
            monsoonMissedCount={monsoonMissedCount}
          />

          <DataProvenance meta={meta} className="border-b border-border-muted bg-surface" />

          <div className="relative flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
            <section className="relative h-[360px] flex-none border-b-2 border-border md:h-auto md:min-h-0 md:flex-1 md:border-b-0" aria-label="Mumbai road disruption map">
              <MumbaiMap
                onProjectSelect={handleProjectSelect}
                filters={filters}
                projects={projects}
                projectById={projectById}
                currentTodayIST={currentTodayIST}
              />
            </section>

            {selectedProject ? (
              <RoadDetailPanel
                project={selectedProject}
                linkedTenders={selectedProjectTenders}
                disruptionStatus={deriveDisruption(selectedProject, currentTodayIST)}
                daysOverdue={daysOverdue(selectedProject, currentTodayIST)}
                onClose={() => setSelectedProjectId(null)}
              />
            ) : (
              <DossierPanel
                idPrefix="desktop"
                className="hidden md:flex"
                activeTab={activeTab}
                onActiveTabChange={setActiveTab}
                sortedContractors={sortedContractors}
                selectedContractor={selectedContractor}
                showAllContractors={showAllContractors}
                contractorSort={contractorSort}
                onContractorSortChange={setContractorSort}
                onContractorSelect={setSelectedContractor}
                onShowAllContractorsChange={setShowAllContractors}
                tenders={tenders}
                onTenderContractorClick={handleTenderContractorClick}
              />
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
                  aria-label="Contractor and tender dossiers"
                  className="fixed inset-x-0 bottom-0 z-sheet h-[78dvh] border-t-2 border-border bg-surface shadow-[0_-2px_0_#24211c] md:hidden"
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
                      tenders={tenders}
                      onTenderContractorClick={handleTenderContractorClick}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      )}
    </div>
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
  tenders,
  onTenderContractorClick,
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
  tenders: Tender[];
  onTenderContractorClick: (name: string) => void;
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
              ? "bg-surface-elevated text-civic shadow-[inset_0_-3px_0_#b74379]"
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
              ? "bg-surface-elevated text-civic shadow-[inset_0_-3px_0_#b74379]"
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
          <TenderPanel tenders={tenders} onContractorClick={onTenderContractorClick} />
        </div>
      )}
    </aside>
  );
}

function ContractorPanel({
  panelId,
  labelledBy,
  sortedContractors,
  selectedContractor,
  showAllContractors,
  contractorSort,
  onContractorSortChange,
  onContractorSelect,
  onShowAllContractorsChange,
}: {
  panelId: string;
  labelledBy: string;
  sortedContractors: ContractorDossier[];
  selectedContractor: string | null;
  showAllContractors: boolean;
  contractorSort: ContractorSort;
  onContractorSortChange: (sort: ContractorSort) => void;
  onContractorSelect: (name: string | null) => void;
  onShowAllContractorsChange: (show: boolean) => void;
}) {
  return (
    <div role="tabpanel" id={panelId} aria-labelledby={labelledBy} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="border-b border-border bg-surface px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold tracking-tight">Contractor dossiers</h2>
          <select
            value={contractorSort}
            onChange={(e) => onContractorSortChange(e.target.value as ContractorSort)}
            aria-label="Sort contractors"
            className="min-h-11 border border-border bg-surface-elevated px-2 text-xs font-medium text-text-secondary shadow-ledger focus:border-civic focus:outline-none"
          >
            <option value="overdue">Sort: Overdue</option>
            <option value="efficiency">Sort: Efficiency</option>
            <option value="projects">Sort: Projects</option>
            <option value="volume">Sort: Volume</option>
          </select>
        </div>
        <p className="text-text-muted text-xs mt-1">
          {sortedContractors.length} contractors. Click to expand details.
        </p>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto bg-paper p-4">
        {(showAllContractors ? sortedContractors : sortedContractors.slice(0, 10)).map((c) => {
          const accountabilityFragments: string[] = [];

          if (c.total_tender_value > 0) {
            const costPerKm =
              c.cost_per_km_rupees !== null ? ` (\u20b9/km: ${formatCurrency(c.cost_per_km_rupees)})` : "";
            accountabilityFragments.push(`${formatCurrency(c.total_tender_value)} in linked tenders${costPerKm}`);
          }
          if (c.delivered_km > 0) {
            accountabilityFragments.push(`${c.delivered_km} km delivered`);
          }
          if (c.overdue_projects > 0 && c.avg_days_overdue > 0) {
            accountabilityFragments.push(
              `${c.overdue_projects} project${c.overdue_projects !== 1 ? "s" : ""} late by avg ${c.avg_days_overdue} days`
            );
          }

          return (
            <div
              key={c.name}
              role="button"
              tabIndex={0}
              aria-expanded={selectedContractor === c.name}
              className={`pressable cursor-pointer border bg-surface-elevated p-4 shadow-ledger transition-colors hover:border-civic ${
                c.overdue_projects > 0 ? "border-accent-red/30" : "border-border"
              }`}
              onClick={() => onContractorSelect(c.name === selectedContractor ? null : c.name)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onContractorSelect(c.name === selectedContractor ? null : c.name);
                }
              }}
            >
              <div className="flex items-start justify-between">
                <div className="pr-2 text-sm font-semibold leading-tight">{c.name}</div>
                <div className="text-right flex-shrink-0">
                  <div className={`font-mono text-lg font-semibold ${c.efficiency_score < 30 ? "text-accent-red" : c.efficiency_score < 60 ? "text-accent-orange" : "text-accent-green"}`}>
                    {c.efficiency_score}%
                  </div>
                  <div className="text-xs text-text-muted">efficiency</div>
                </div>
              </div>

              {selectedContractor === c.name && (
                <div className="mt-3 space-y-2 border-t border-border-muted pt-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-text-muted">Volume:</span>{" "}
                      <span className="text-text-secondary">{c.total_length_km} km</span>
                    </div>
                    <div>
                      <span className="text-text-muted">Projects:</span>{" "}
                      <span className="text-text-secondary">{c.total_projects}</span>
                    </div>
                    <div>
                      <span className="text-text-muted">Completed:</span>{" "}
                      <span className="text-accent-green">{c.completed_projects}</span>
                    </div>
                    <div>
                      <span className="text-text-muted">In Progress:</span>{" "}
                      <span className="text-accent-green">{c.in_progress_projects}</span>
                    </div>
                    {c.overdue_projects > 0 && (
                      <div className="col-span-2">
                        <span className="text-accent-red font-semibold">
                          {c.overdue_projects} OVERDUE
                        </span>
                        {c.avg_days_overdue > 0 && (
                          <span className="text-text-muted ml-1">
                            (avg {c.avg_days_overdue} days late)
                          </span>
                        )}
                      </div>
                    )}
                    {c.not_started_projects > 0 && (
                      <div className="col-span-2">
                        <span className="text-accent-orange">
                          {c.not_started_projects} not started
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-text-muted">
                    Wards: {c.wards.slice(0, 5).join(", ")}{c.wards.length > 5 ? ` +${c.wards.length - 5} more` : ""}
                  </div>
                  {c.linked_tenders_count > 0 && (
                    <div className="border-t border-border-muted pt-2">
                      <span className="text-xs font-semibold text-civic">
                        {c.linked_tenders_count} linked tender{c.linked_tenders_count !== 1 ? "s" : ""}
                      </span>
                      {c.total_tender_value > 0 && (
                        <span className="text-xs text-text-muted ml-1">
                          (total value: {formatCurrency(c.total_tender_value)})
                        </span>
                      )}
                    </div>
                  )}
                  {accountabilityFragments.length > 0 && (
                    <div className="border-t border-border-muted pt-2">
                      <div className="text-xs font-semibold text-text-secondary">Accountability</div>
                      <div className="text-xs text-text-muted mt-1">
                        {accountabilityFragments.join(" \u00b7 ")}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {sortedContractors.length > 10 && (
          <button
            onClick={() => onShowAllContractorsChange(!showAllContractors)}
            className="pressable min-h-11 w-full border border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-text-muted shadow-ledger transition-colors hover:border-civic hover:text-civic"
          >
            {showAllContractors ? "Show Less" : `Show All ${sortedContractors.length} Contractors`}
          </button>
        )}
      </div>
    </div>
  );
}

function DashboardState({ label, detail }: { label: string; detail?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center bg-background px-4">
      <div className="max-w-md border border-border bg-surface-elevated p-6 text-center shadow-ledger">
        <div className="font-semibold text-text-secondary">{label}</div>
        {detail && <div className="text-text-muted text-sm mt-2">{detail}</div>}
      </div>
    </div>
  );
}
