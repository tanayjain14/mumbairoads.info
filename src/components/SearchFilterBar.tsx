"use client";

import { useCallback } from "react";
import Link from "next/link";
import InfoTip from "@/components/InfoTip";
import { statusColor } from "@/components/Map/statusLabels";
import SearchNavigator from "@/components/SearchNavigator";
import { wardNames } from "./wardNames";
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
  { key: "overdue", label: "Overdue" },
  { key: "awaiting_closeout", label: "Awaiting closeout" },
  { key: "neglected", label: "Not Started" },
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "on_hold", label: "On Hold" },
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
  const monsoonLabel =
    monsoonMissedCount > 0
      ? `Past monsoon deadline (${monsoonMissedCount.toLocaleString("en-IN")})`
      : "Past monsoon deadline";

  const handleDisruptionToggle = useCallback(
    (key: DisruptionStatus) => {
      onFilterChange(toggleDisruption(filters, key));
    },
    [filters, onFilterChange],
  );

  const toggleMonsoonMissed = useCallback(() => {
    onFilterChange({ ...filters, monsoonMissed: !filters.monsoonMissed });
  }, [filters, onFilterChange]);

  const clearFilters = useCallback(() => {
    onFilterChange({ disruptions: [], ward: null, contractor: null, monsoonMissed: false });
  }, [onFilterChange]);

  return (
    <section className="border-b border-border bg-surface px-3 py-2.5 md:px-5" aria-label="Road project filters">
      <div className="road-filters">
        <SearchNavigator
          projects={projects}
          contractors={contractors}
          currentTodayIST={currentTodayIST}
          onSelectRoad={onSelectRoad}
          onSelectContractor={onSelectContractor}
          onSelectPlace={onSelectPlace}
        />

        <div className="status-filters">
          {DISRUPTION_CHIPS.map((chip) => (
            <button
              key={chip.key}
              style={{ "--dot": statusColor(chip.key) } as React.CSSProperties}
              onClick={() => handleDisruptionToggle(chip.key)}
              aria-pressed={filters.disruptions.includes(chip.key)}
            >
              <span className="status-dot" aria-hidden="true" />
              {chip.label}
            </button>
          ))}
          <div className="flex items-center gap-1.5 max-md:col-span-2">
            <button onClick={toggleMonsoonMissed} aria-pressed={filters.monsoonMissed}>
              {monsoonLabel}
            </button>
            <InfoTip term="Past monsoon deadline">
              Roads BMC still lists as In Progress whose end date fell on or before 31 May - the pre-monsoon deadline.
              Roads whose BMC records show the final concrete (PQC) at 100%, or a past PQC completion date backed by
              near-complete progress, are not counted. A BMC progress photo alone does not exempt a road.
            </InfoTip>
          </div>
          <Link href="/monsoon" className="link">
            Monsoon report
          </Link>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <select
              aria-label="Filter by ward"
              value={filters.ward ?? ""}
              onChange={(e) => onFilterChange({ ...filters, ward: e.target.value || null })}
              className="field select-control flex-1"
            >
              <option value="">All Wards</option>
              {wards.map((w) => (
                <option key={w} value={w}>
                  {wardNames[w] ? `${w} · ${wardNames[w]}` : w}
                </option>
              ))}
            </select>
            <InfoTip term="Ward">
              Mumbai&apos;s municipal administration is divided into lettered wards (e.g. A, K/W, M/E), each with its
              own ward office. BMC organises road work by ward; filtering here narrows the map and lists to one
              ward&apos;s roads.
            </InfoTip>
          </div>

          <select
            aria-label="Filter by contractor"
            value={filters.contractor ?? ""}
            onChange={(e) => onFilterChange({ ...filters, contractor: e.target.value || null })}
            className="field select-control"
          >
            <option value="">All Contractors</option>
            {contractors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button onClick={clearFilters} className="btn">
            Clear
          </button>
        )}
      </div>
    </section>
  );
}
