"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { DisruptionStatus, FilterState } from "@/lib/data/types";

interface SearchFilterBarProps {
  wards: string[];
  contractors: string[];
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
}

const DISRUPTION_CHIPS = [
  { key: "overdue", label: "Overdue", color: "bg-accent-red/20 border-accent-red/50 text-accent-red" },
  { key: "neglected", label: "Neglected", color: "bg-accent-orange/20 border-accent-orange/50 text-accent-orange" },
  { key: "active", label: "Active", color: "bg-accent-green/20 border-accent-green/50 text-accent-green" },
  { key: "completed", label: "Completed", color: "bg-accent-cyan/20 border-accent-cyan/50 text-accent-cyan" },
] as const;

export default function SearchFilterBar({ wards, contractors, filters, onFilterChange }: SearchFilterBarProps) {
  const [searchInput, setSearchInput] = useState(filters.search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasActiveFilters = filters.search !== "" || filters.disruptions.length > 0 || filters.ward !== null || filters.contractor !== null;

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

  const clearFilters = useCallback(() => {
    setSearchInput("");
    onFilterChange({ search: "", disruptions: [], ward: null, contractor: null });
  }, [onFilterChange]);

  return (
    <div className="bg-surface border-b border-border px-6 py-3">
      <div className="flex items-center gap-3 flex-wrap">
        {/* Search input */}
        <div className="relative flex-shrink-0" style={{ minWidth: "200px" }}>
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search roads, contractors..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-cyan/50 transition-colors"
          />
        </div>

        {/* Disruption status chips */}
        <div className="flex items-center gap-1.5">
          {DISRUPTION_CHIPS.map((chip) => {
            const isActive = filters.disruptions.includes(chip.key);
            return (
              <button
                key={chip.key}
                onClick={() => toggleDisruption(chip.key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  isActive
                    ? chip.color
                    : "bg-surface-elevated border-border text-text-muted hover:text-text-secondary"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Ward dropdown */}
        <select
          value={filters.ward ?? ""}
          onChange={(e) => onFilterChange({ ...filters, ward: e.target.value || null })}
          className="px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm text-text-secondary focus:outline-none focus:border-accent-cyan/50 transition-colors"
        >
          <option value="">All Wards</option>
          {wards.map((w) => (
            <option key={w} value={w}>{w}</option>
          ))}
        </select>

        {/* Contractor dropdown */}
        <select
          value={filters.contractor ?? ""}
          onChange={(e) => onFilterChange({ ...filters, contractor: e.target.value || null })}
          className="px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm text-text-secondary focus:outline-none focus:border-accent-cyan/50 transition-colors max-w-[200px]"
        >
          <option value="">All Contractors</option>
          {contractors.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        {/* Clear filters */}
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="px-3 py-2 text-xs text-text-muted hover:text-accent-red border border-border rounded-lg hover:border-accent-red/50 transition-colors"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
