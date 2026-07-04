"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import InfoTip from "@/components/InfoTip";
import type { DisruptionStatus, FilterState } from "@/lib/data/types";

interface SearchFilterBarProps {
  wards: string[];
  contractors: string[];
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
  monsoonMissedCount?: number;
}

const DISRUPTION_CHIPS = [
  { key: "overdue", label: "Overdue", color: "bg-accent-red/20 border-accent-red/50 text-accent-red" },
  { key: "awaiting_closeout", label: "Awaiting closeout", color: "bg-accent-blue/20 border-accent-blue/50 text-accent-blue" },
  { key: "neglected", label: "Not Started", color: "bg-accent-orange/20 border-accent-orange/50 text-accent-orange" },
  { key: "active", label: "Active", color: "bg-accent-green/20 border-accent-green/50 text-accent-green" },
  { key: "completed", label: "Completed", color: "bg-accent-cyan/20 border-accent-cyan/50 text-accent-cyan" },
] as const;

export default function SearchFilterBar({
  wards,
  contractors,
  filters,
  onFilterChange,
  monsoonMissedCount = 0,
}: SearchFilterBarProps) {
  const [searchInput, setSearchInput] = useState(filters.search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasActiveFilters =
    filters.search !== "" ||
    filters.disruptions.length > 0 ||
    filters.ward !== null ||
    filters.contractor !== null ||
    filters.monsoonMissed;
  const monsoonLabel = monsoonMissedCount > 0 ? `Past monsoon deadline (${monsoonMissedCount.toLocaleString("en-IN")})` : "Past monsoon deadline";

  // Debounce search input
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (searchInput !== filters.search) {
        onFilterChange({ ...filters, search: searchInput });
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchInput]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync external search changes
  useEffect(() => {
    setSearchInput(filters.search);
  }, [filters.search]);

  const toggleDisruption = useCallback((key: DisruptionStatus) => {
    const next = filters.disruptions.includes(key)
      ? filters.disruptions.filter((d) => d !== key)
      : [...filters.disruptions, key];
    onFilterChange({ ...filters, disruptions: next });
  }, [filters, onFilterChange]);

  const toggleMonsoonMissed = useCallback(() => {
    onFilterChange({ ...filters, monsoonMissed: !filters.monsoonMissed });
  }, [filters, onFilterChange]);

  const clearFilters = useCallback(() => {
    setSearchInput("");
    onFilterChange({ search: "", disruptions: [], ward: null, contractor: null, monsoonMissed: false });
  }, [onFilterChange]);

  return (
    <section className="border-b border-border bg-paper px-3 py-2 md:px-6 md:py-3" aria-label="Road project filters">
      <div className="grid gap-2 md:gap-3 lg:gap-2 lg:grid-cols-[minmax(180px,0.6fr)_auto_minmax(130px,0.45fr)_minmax(160px,0.6fr)_auto] lg:items-center">
        <div className="relative min-w-0">
          <svg
            aria-hidden="true"
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search roads…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-11 w-full border border-border bg-surface-elevated pl-9 pr-3 text-sm text-text-primary shadow-ledger placeholder:text-text-muted transition-colors focus:border-civic focus:outline-none"
          />
        </div>

        <div className="-mx-3 overflow-x-auto px-3 lg:mx-0 lg:px-0">
          <div className="flex min-w-max items-center gap-1.5">
            {DISRUPTION_CHIPS.map((chip) => {
              const isActive = filters.disruptions.includes(chip.key);
              return (
                <button
                  key={chip.key}
                  onClick={() => toggleDisruption(chip.key)}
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
                deadline. Roads whose BMC records already show final concrete (PQC) reported 100%, a recorded PQC
                completion date, or a completion photo are not counted.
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
              className="select-control h-11 min-w-0 flex-1 border border-border bg-surface-elevated text-sm text-text-secondary shadow-ledger transition-colors focus:border-civic focus:outline-none"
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
            className="select-control h-11 min-w-0 border border-border bg-surface-elevated text-sm text-text-secondary shadow-ledger transition-colors focus:border-civic focus:outline-none"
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
