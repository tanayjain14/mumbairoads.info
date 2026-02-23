"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import StatsBar from "@/components/StatsBar";
import SearchFilterBar from "@/components/SearchFilterBar";
import RoadDetailPanel from "@/components/RoadDetailPanel";
import TenderPanel from "@/components/TenderPanel";
import type { ContractorDossier, DisruptionStats, FilterState } from "@/lib/types";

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

export default function Dashboard() {
  const [selectedRoad, setSelectedRoad] = useState<number | null>(null);
  const [selectedContractor, setSelectedContractor] = useState<string | null>(null);
  const [stats, setStats] = useState<DisruptionStats | null>(null);
  const [contractors, setContractors] = useState<ContractorDossier[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [activeTab, setActiveTab] = useState<SidePanelTab>("contractors");
  const [filters, setFilters] = useState<FilterState>({ search: "", disruptions: [], ward: null, contractor: null });
  const [showAllContractors, setShowAllContractors] = useState(false);
  const [contractorSort, setContractorSort] = useState<"overdue" | "efficiency" | "projects" | "volume">("overdue");

  // Stats fetch - re-runs when filters change
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ format: "stats" });
    if (filters.ward) params.set("ward", filters.ward);
    if (filters.contractor) params.set("contractor", filters.contractor);
    if (filters.disruptions.length > 0) params.set("disruption", filters.disruptions.join(","));
    if (filters.search) params.set("search", filters.search);

    fetch(`/api/projects?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setStats(data))
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });

    setLastUpdated(new Date().toLocaleTimeString());

    return () => controller.abort();
  }, [filters.ward, filters.contractor, JSON.stringify(filters.disruptions), filters.search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Contractors fetch - mount only
  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/contractors/dossiers?sort=overdue", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setContractors(data))
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });

    return () => controller.abort();
  }, []);

  const handleRoadSelect = useCallback((roadId: number | null) => {
    setSelectedRoad(roadId);
  }, []);

  const handleFilterChange = useCallback((newFilters: FilterState) => {
    setFilters(newFilters);
  }, []);

  const wardList = useMemo(() => {
    const allWards = new Set<string>();
    contractors.forEach((c) => c.wards.forEach((w) => allWards.add(w)));
    return Array.from(allWards).sort();
  }, [contractors]);

  const handleDisruptionToggle = useCallback((disruption: string) => {
    setFilters((prev) => ({
      ...prev,
      disruptions: prev.disruptions.includes(disruption)
        ? prev.disruptions.filter((d) => d !== disruption)
        : [...prev.disruptions, disruption],
    }));
  }, []);

  const handleExport = useCallback(() => {
    const params = new URLSearchParams({ format: "csv" });
    if (filters.ward) params.set("ward", filters.ward);
    if (filters.contractor) params.set("contractor", filters.contractor);
    if (filters.disruptions.length > 0) params.set("disruption", filters.disruptions.join(","));
    if (filters.search) params.set("search", filters.search);
    window.open(`/api/export?${params.toString()}`, "_blank");
  }, [filters]);

  const contractorNames = useMemo(
    () => contractors.map((c) => c.name),
    [contractors]
  );

  const statsBarPayload = useMemo(() => {
    if (!stats) return null;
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
      {/* Header */}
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
            Last updated: {lastUpdated}
          </span>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-surface-elevated border border-border rounded-lg text-sm hover:bg-border transition-colors"
          >
            Export CSV
          </button>
        </div>
      </header>

      {/* Stats Bar */}
      {statsBarPayload && (
        <StatsBar
          stats={statsBarPayload}
          activeDisruptions={filters.disruptions}
          onDisruptionToggle={handleDisruptionToggle}
        />
      )}

      {/* Search & Filter Bar */}
      <SearchFilterBar
        wards={wardList}
        contractors={contractorNames}
        filters={filters}
        onFilterChange={handleFilterChange}
      />

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Map */}
        <div className="flex-1 relative">
          <MumbaiMap onRoadSelect={handleRoadSelect} filters={filters} />
        </div>

        {/* Side Panel - Road Detail or Tabbed View */}
        {selectedRoad ? (
          <RoadDetailPanel
            roadId={selectedRoad}
            onClose={() => setSelectedRoad(null)}
          />
        ) : (
          <div className="w-96 bg-surface border-l border-border flex flex-col h-full overflow-hidden">
            {/* Tabs */}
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

            {/* Tab Content */}
            {activeTab === "contractors" ? (
              <div role="tabpanel" id="tabpanel-contractors" aria-labelledby="tab-contractors" className="flex flex-col flex-1 overflow-hidden">
                <div className="p-4 border-b border-border">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-lg">Contractor Dossiers</h2>
                    <select
                      value={contractorSort}
                      onChange={(e) => setContractorSort(e.target.value as typeof contractorSort)}
                      className="px-2 py-1 bg-surface-elevated border border-border rounded text-xs text-text-secondary focus:outline-none focus:border-accent-cyan/50"
                    >
                      <option value="overdue">Sort: Overdue</option>
                      <option value="efficiency">Sort: Efficiency</option>
                      <option value="projects">Sort: Projects</option>
                      <option value="volume">Sort: Volume</option>
                    </select>
                  </div>
                  <p className="text-text-muted text-xs mt-1">
                    {contractors.length} contractors. Click to expand details.
                  </p>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {(showAllContractors ? sortedContractors : sortedContractors.slice(0, 10)).map((c) => (
                    <div
                      key={c.name}
                      role="button"
                      tabIndex={0}
                      aria-expanded={selectedContractor === c.name}
                      className={`bg-surface-elevated border rounded-lg p-4 cursor-pointer hover:border-accent-cyan/50 transition-colors ${
                        c.overdue_projects > 0 ? 'border-accent-red/30' : 'border-border'
                      }`}
                      onClick={() => setSelectedContractor(c.name === selectedContractor ? null : c.name)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedContractor(c.name === selectedContractor ? null : c.name);
                        }
                      }}
                    >
                      <div className="flex items-start justify-between">
                        <div className="font-medium text-sm leading-tight pr-2">{c.name}</div>
                        <div className="text-right flex-shrink-0">
                          <div className={`text-lg font-bold ${c.efficiency_score < 30 ? 'text-accent-red' : c.efficiency_score < 60 ? 'text-accent-orange' : 'text-accent-green'}`}>
                            {c.efficiency_score}%
                          </div>
                          <div className="text-xs text-text-muted">efficiency</div>
                        </div>
                      </div>

                      {selectedContractor === c.name && (
                        <div className="mt-3 pt-3 border-t border-border space-y-2">
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-text-muted">Volume:</span>{' '}
                              <span className="text-text-secondary">{c.total_length_km} km</span>
                            </div>
                            <div>
                              <span className="text-text-muted">Projects:</span>{' '}
                              <span className="text-text-secondary">{c.total_projects}</span>
                            </div>
                            <div>
                              <span className="text-text-muted">Completed:</span>{' '}
                              <span className="text-accent-green">{c.completed_projects}</span>
                            </div>
                            <div>
                              <span className="text-text-muted">In Progress:</span>{' '}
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
                            Wards: {c.wards.slice(0, 5).join(', ')}{c.wards.length > 5 ? ` +${c.wards.length - 5} more` : ''}
                          </div>
                          {c.linked_tenders_count > 0 && (
                            <div className="pt-2 border-t border-border">
                              <span className="text-xs text-accent-cyan">
                                {c.linked_tenders_count} linked tender{c.linked_tenders_count !== 1 ? 's' : ''}
                              </span>
                              {c.total_tender_value > 0 && (
                                <span className="text-xs text-text-muted ml-1">
                                  (total value: {c.total_tender_value >= 10000000
                                    ? `₹${(c.total_tender_value / 10000000).toFixed(1)} Cr`
                                    : c.total_tender_value >= 100000
                                      ? `₹${(c.total_tender_value / 100000).toFixed(1)} L`
                                      : `₹${c.total_tender_value.toLocaleString("en-IN")}`})
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                  {contractors.length > 10 && (
                    <button
                      onClick={() => setShowAllContractors((prev) => !prev)}
                      className="w-full py-2 text-xs text-text-muted hover:text-accent-cyan border border-border rounded-lg hover:border-accent-cyan/50 transition-colors"
                    >
                      {showAllContractors ? `Show Less` : `Show All ${contractors.length} Contractors`}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div role="tabpanel" id="tabpanel-tenders" aria-labelledby="tab-tenders" className="flex flex-col flex-1 overflow-hidden">
                <TenderPanel onContractorClick={handleTenderContractorClick} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
