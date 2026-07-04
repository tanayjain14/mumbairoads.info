"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import StatsBar from "@/components/StatsBar";
import SearchFilterBar from "@/components/SearchFilterBar";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import TenderPanel from "@/components/TenderPanel";
import { computeDossiers, computeStats } from "@/lib/data/aggregate";
import { projectsToCsv } from "@/lib/data/csv";
import { daysOverdue, deriveDisruption, todayIST } from "@/lib/data/derive";
import { applyFilters } from "@/lib/data/filter";
import { loadDashboardData } from "@/lib/data/load";
import { formatCurrency, formatTimestampIST } from "@/lib/format";
import type { ContractorDossier, DisruptionStatus, FilterState, Meta, Project, Tender } from "@/lib/data/types";

// Dynamic import with SSR disabled - required for Leaflet
const MumbaiMap = dynamic(() => import("@/components/Map/MumbaiMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-background">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-accent-cyan border-t-transparent rounded-full animate-spin mx-auto" />
        <div className="text-text-muted text-sm mt-2">Loading map...</div>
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
    <div className="h-screen flex flex-col overflow-hidden">
      <header className="bg-surface border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 bg-accent-green rounded-full animate-pulse" />
          <h1 className="text-xl font-semibold tracking-tight">
            MUMBAI ROADS MONITOR
          </h1>
          <span className="text-xs text-text-muted bg-surface-elevated px-2 py-1 rounded">
            Contractor Accountability
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-text-muted text-sm">
            Last updated: {formatTimestampIST(meta?.scrapedAt)}
          </span>
          <button
            onClick={handleExport}
            disabled={loading || !!dataError}
            className="px-4 py-2 bg-surface-elevated border border-border rounded-lg text-sm hover:bg-border transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Export CSV
          </button>
        </div>
      </header>

      {loading ? (
        <DashboardState label="Loading dashboard data..." />
      ) : dataError ? (
        <DashboardState label="Data files could not be loaded" detail={dataError} />
      ) : (
        <>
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
          />

          <div className="flex-1 flex overflow-hidden">
            <div className="flex-1 relative">
              <MumbaiMap
                onProjectSelect={setSelectedProjectId}
                filters={filters}
                projects={projects}
                projectById={projectById}
                currentTodayIST={currentTodayIST}
              />
            </div>

            {selectedProject ? (
              <RoadDetailPanel
                project={selectedProject}
                linkedTenders={selectedProjectTenders}
                disruptionStatus={deriveDisruption(selectedProject, currentTodayIST)}
                daysOverdue={daysOverdue(selectedProject, currentTodayIST)}
                onClose={() => setSelectedProjectId(null)}
              />
            ) : (
              <div className="w-96 bg-surface border-l border-border flex flex-col h-full overflow-hidden">
                <div className="flex border-b border-border" role="tablist">
                  <button
                    role="tab"
                    id="tab-contractors"
                    aria-selected={activeTab === "contractors"}
                    aria-controls="tabpanel-contractors"
                    className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                      activeTab === "contractors"
                        ? "text-accent-cyan border-b-2 border-accent-cyan bg-surface-elevated"
                        : "text-text-muted hover:text-text-secondary"
                    }`}
                    onClick={() => setActiveTab("contractors")}
                  >
                    Contractors
                  </button>
                  <button
                    role="tab"
                    id="tab-tenders"
                    aria-selected={activeTab === "tenders"}
                    aria-controls="tabpanel-tenders"
                    className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                      activeTab === "tenders"
                        ? "text-accent-cyan border-b-2 border-accent-cyan bg-surface-elevated"
                        : "text-text-muted hover:text-text-secondary"
                    }`}
                    onClick={() => setActiveTab("tenders")}
                  >
                    Tenders
                  </button>
                </div>

                {activeTab === "contractors" ? (
                  <ContractorPanel
                    sortedContractors={sortedContractors}
                    selectedContractor={selectedContractor}
                    showAllContractors={showAllContractors}
                    contractorSort={contractorSort}
                    onContractorSortChange={setContractorSort}
                    onContractorSelect={setSelectedContractor}
                    onShowAllContractorsChange={setShowAllContractors}
                  />
                ) : (
                  <div role="tabpanel" id="tabpanel-tenders" aria-labelledby="tab-tenders" className="flex flex-col flex-1 overflow-hidden">
                    <TenderPanel tenders={tenders} onContractorClick={handleTenderContractorClick} />
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ContractorPanel({
  sortedContractors,
  selectedContractor,
  showAllContractors,
  contractorSort,
  onContractorSortChange,
  onContractorSelect,
  onShowAllContractorsChange,
}: {
  sortedContractors: ContractorDossier[];
  selectedContractor: string | null;
  showAllContractors: boolean;
  contractorSort: ContractorSort;
  onContractorSortChange: (sort: ContractorSort) => void;
  onContractorSelect: (name: string | null) => void;
  onShowAllContractorsChange: (show: boolean) => void;
}) {
  return (
    <div role="tabpanel" id="tabpanel-contractors" aria-labelledby="tab-contractors" className="flex flex-col flex-1 overflow-hidden">
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-lg">Contractor Dossiers</h2>
          <select
            value={contractorSort}
            onChange={(e) => onContractorSortChange(e.target.value as ContractorSort)}
            className="px-2 py-1 bg-surface-elevated border border-border rounded text-xs text-text-secondary focus:outline-none focus:border-accent-cyan/50"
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
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
              className={`bg-surface-elevated border rounded-lg p-4 cursor-pointer hover:border-accent-cyan/50 transition-colors ${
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
                <div className="font-medium text-sm leading-tight pr-2">{c.name}</div>
                <div className="text-right flex-shrink-0">
                  <div className={`text-lg font-bold ${c.efficiency_score < 30 ? "text-accent-red" : c.efficiency_score < 60 ? "text-accent-orange" : "text-accent-green"}`}>
                    {c.efficiency_score}%
                  </div>
                  <div className="text-xs text-text-muted">efficiency</div>
                </div>
              </div>

              {selectedContractor === c.name && (
                <div className="mt-3 pt-3 border-t border-border space-y-2">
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
                      <span className="text-accent-cyan">{c.in_progress_projects}</span>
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
                    <div className="pt-2 border-t border-border">
                      <span className="text-xs text-accent-cyan">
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
                    <div className="pt-2 border-t border-border">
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
            className="w-full py-2 text-xs text-text-muted hover:text-accent-cyan border border-border rounded-lg hover:border-accent-cyan/50 transition-colors"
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
    <div className="flex-1 flex items-center justify-center bg-background">
      <div className="bg-surface-elevated border border-border rounded-lg p-6 max-w-md text-center">
        <div className="text-text-secondary font-medium">{label}</div>
        {detail && <div className="text-text-muted text-sm mt-2">{detail}</div>}
      </div>
    </div>
  );
}
