"use client";

import { useCallback } from "react";
import Link from "next/link";
import InfoTip from "@/components/InfoTip";
import SearchNavigator from "@/components/SearchNavigator";
import { isFilterActive, toggleDisruption } from "@/lib/data/filter";
import type { PlaceResult } from "@/lib/search/geocode";
import type { DashboardProject, DisruptionStatus, FilterState } from "@/lib/data/types";

interface SearchFilterBarProps {
  projects: DashboardProject[];
  wards: string[];
  contractors: string[];
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
  currentTodayIST: string;
  onSelectRoad: (projectId: string) => void;
  onSelectContractor: (name: string) => void;
  onSelectPlace: (place: PlaceResult) => void;
  monsoonMissedCount?: number;
}

const DISRUPTION_CHIPS = [
  { key: "overdue", label: "Overdue", color: "bg-accent-red/20 border-accent-red/50 text-accent-red" },
  { key: "awaiting_closeout", label: "Awaiting closeout", color: "bg-accent-blue/20 border-accent-blue/50 text-accent-blue" },
  { key: "neglected", label: "Not Started", color: "bg-accent-orange/20 border-accent-orange/50 text-accent-orange" },
  { key: "active", label: "Active", color: "bg-accent-green/20 border-accent-green/50 text-accent-green" },
  { key: "completed", label: "Completed", color: "bg-accent-cyan/20 border-accent-cyan/50 text-accent-cyan" },
  { key: "on_hold", label: "On Hold", color: "bg-accent-yellow/20 border-accent-yellow/50 text-accent-yellow" },
] as const;

export default function SearchFilterBar({
  projects,
  wards,
  contractors,
  filters,
  onFilterChange,
  currentTodayIST,
  onSelectRoad,
  onSelectContractor,
  onSelectPlace,
  monsoonMissedCount = 0,
}: SearchFilterBarProps) {
  const hasActiveFilters = isFilterActive(filters);
  const monsoonLabel = monsoonMissedCount > 0 ? `Past monsoon deadline (${monsoonMissedCount.toLocaleString("en-IN")})` : "Past monsoon deadline";

  const handleDisruptionToggle = useCallback((key: DisruptionStatus) => {
    onFilterChange(toggleDisruption(filters, key));
  }, [filters, onFilterChange]);

  const toggleMonsoonMissed = useCallback(() => {
    onFilterChange({ ...filters, monsoonMissed: !filters.monsoonMissed });
  }, [filters, onFilterChange]);

  const clearFilters = useCallback(() => {
    onFilterChange({ disruptions: [], ward: null, contractor: null, monsoonMissed: false });
  }, [onFilterChange]);

  return (
    <section className="border-b border-border bg-paper px-3 py-2 md:px-6 md:py-3" aria-label="Road project filters">
      <div className="grid gap-2 md:gap-3 lg:grid-cols-[1fr_0.45fr_0.75fr_auto] lg:items-center min-[108rem]:grid-cols-[minmax(19rem,1fr)_auto_minmax(9.5rem,0.45fr)_minmax(11rem,0.75fr)_auto]">
        <SearchNavigator
          projects={projects}
          contractors={contractors}
          currentTodayIST={currentTodayIST}
          onSelectRoad={onSelectRoad}
          onSelectContractor={onSelectContractor}
          onSelectPlace={onSelectPlace}
        />

        <div className="-mx-3 overflow-x-auto px-3 lg:mx-0 lg:px-0 lg:max-[108rem]:col-span-full lg:max-[108rem]:row-start-2">
          <div className="flex min-w-max items-center gap-1.5">
            {DISRUPTION_CHIPS.map((chip) => {
              const isActive = filters.disruptions.includes(chip.key);
              return (
                <button
                  key={chip.key}
                  onClick={() => handleDisruptionToggle(chip.key)}
                  aria-pressed={isActive}
                  className={`min-h-11 whitespace-nowrap border px-2 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? chip.color
                      : "border-border bg-surface-elevated text-text-muted shadow-ledger hover:text-text-secondary"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            <div className="flex items-center gap-1.5">
              <button
                onClick={toggleMonsoonMissed}
                aria-pressed={filters.monsoonMissed}
                className={`min-h-11 whitespace-nowrap border px-2 py-2 text-xs font-semibold transition-colors ${
                  filters.monsoonMissed
                    ? "border-civic/50 bg-civic/10 text-civic"
                    : "border-border bg-surface-elevated text-text-muted shadow-ledger hover:text-text-secondary"
                }`}
              >
                {monsoonLabel}
              </button>
              <InfoTip term="Past monsoon deadline">
                Roads BMC still lists as In Progress whose end date fell on or before 31 May - the pre-monsoon
                deadline. Roads whose BMC records show the final concrete (PQC) at 100%, or a past PQC completion
                date backed by near-complete progress, are not counted. A BMC progress photo alone does not exempt a
                road.
              </InfoTip>
            </div>
            <Link
              href="/monsoon"
              className="inline-flex min-h-11 items-center whitespace-nowrap border border-border bg-paper px-2 py-2 text-xs font-semibold text-civic shadow-ledger transition-colors hover:border-civic hover:bg-surface"
            >
              Monsoon report
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:gap-3 lg:contents">
          <div className="flex min-w-0 items-center gap-1.5">
            <select
              aria-label="Filter by ward"
              value={filters.ward ?? ""}
              onChange={(e) => onFilterChange({ ...filters, ward: e.target.value || null })}
              className="select-control h-11 min-w-0 flex-1 border border-border bg-surface-elevated text-sm text-text-secondary shadow-ledger transition-colors focus:border-civic focus:outline-hidden"
            >
              <option value="">All Wards</option>
              {wards.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
            <InfoTip term="Ward">
              Mumbai&apos;s municipal administration is divided into lettered wards (e.g. A, K/W, M/E), each with its own
              ward office. BMC organises road work by ward; filtering here narrows the map and lists to one ward&apos;s
              roads.
            </InfoTip>
          </div>

          <select
            aria-label="Filter by contractor"
            value={filters.contractor ?? ""}
            onChange={(e) => onFilterChange({ ...filters, contractor: e.target.value || null })}
            className="select-control h-11 min-w-0 border border-border bg-surface-elevated text-sm text-text-secondary shadow-ledger transition-colors focus:border-civic focus:outline-hidden"
          >
            <option value="">All Contractors</option>
            {contractors.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="min-h-11 whitespace-nowrap border border-border bg-surface-elevated px-2 py-2 text-xs font-semibold text-text-muted shadow-ledger transition-colors hover:border-accent-red/50 hover:text-accent-red"
          >
            Clear
          </button>
        )}
      </div>
    </section>
  );
}
