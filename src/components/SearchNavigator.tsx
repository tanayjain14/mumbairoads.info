"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { daysOverdue, deriveDisruption } from "@/lib/data/derive";
import type { DisruptionStatus, Project } from "@/lib/data/types";
import { geocodeMumbai, type PlaceResult } from "@/lib/search/geocode";
import { searchContractors, searchRoads } from "@/lib/search/match";
import { getStatusDisplayText, MAP_LEGEND_ITEMS } from "@/components/Map/statusLabels";

interface SearchNavigatorProps {
  projects: readonly Project[];
  contractors: readonly string[];
  currentTodayIST: string;
  onSelectRoad: (projectId: string) => void;
  onSelectContractor: (name: string) => void;
  onSelectPlace: (place: PlaceResult) => void;
}

interface OptionBase {
  id: string;
  index: number;
  label: string;
}

type RoadOption = OptionBase & { kind: "road"; project: Project };
type ContractorOption = OptionBase & { kind: "contractor"; name: string };
type PlaceOption = OptionBase & { kind: "place"; place: PlaceResult };
type SearchOption = RoadOption | ContractorOption | PlaceOption;

interface OptionGroups {
  roads: RoadOption[];
  contractors: ContractorOption[];
  places: PlaceOption[];
  all: SearchOption[];
}

const ROAD_LIMIT = 6;
const CONTRACTOR_LIMIT = 4;
const PLACES_DEBOUNCE_MS = 350;

const STATUS_DOT_CLASS: Record<DisruptionStatus, string> = {
  overdue: "bg-accent-red",
  awaiting_closeout: "bg-accent-blue",
  neglected: "bg-accent-orange",
  active: "bg-accent-green",
  completed: "bg-accent-cyan",
  on_hold: "bg-accent-yellow",
};

export default function SearchNavigator({
  projects,
  contractors,
  currentTodayIST,
  onSelectRoad,
  onSelectContractor,
  onSelectPlace,
}: SearchNavigatorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [querySource, setQuerySource] = useState<"typed" | "selection" | "clear">("clear");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState(false);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const roadMatches = useMemo(() => searchRoads(projects, query, ROAD_LIMIT), [projects, query]);
  const contractorMatches = useMemo(
    () => searchContractors(contractors, query, CONTRACTOR_LIMIT),
    [contractors, query]
  );

  const optionGroups = useMemo<OptionGroups>(() => {
    const roadOptions: RoadOption[] = roadMatches.map((project, index) => ({
        kind: "road" as const,
        id: `${listboxId}-option-${index}`,
        index,
        label: project.roadName,
        project,
    }));

    const contractorOffset = roadOptions.length;
    const contractorOptions: ContractorOption[] = contractorMatches.map((name, offset) => {
      const index = contractorOffset + offset;
      return {
        kind: "contractor" as const,
        id: `${listboxId}-option-${index}`,
        index,
        label: name,
        name,
      };
    });

    const placeOffset = contractorOffset + contractorOptions.length;
    const placeOptions: PlaceOption[] = places.map((place, offset) => {
      const index = placeOffset + offset;
      return {
        kind: "place" as const,
        id: `${listboxId}-option-${index}`,
        index,
        label: place.name,
        place,
      };
    });

    return {
      roads: roadOptions,
      contractors: contractorOptions,
      places: placeOptions,
      all: [...roadOptions, ...contractorOptions, ...placeOptions],
    };
  }, [contractorMatches, listboxId, places, roadMatches]);

  const activeOption = activeIndex >= 0 ? optionGroups.all[activeIndex] : undefined;
  const dropdownOpen = isOpen && hasQuery;
  const hasPlaceGroup = placesLoading || placesError || optionGroups.places.length > 0;
  const showEmptyState =
    dropdownOpen &&
    trimmedQuery.length >= 2 &&
    optionGroups.roads.length === 0 &&
    optionGroups.contractors.length === 0 &&
    optionGroups.places.length === 0 &&
    !placesLoading &&
    !placesError;

  useEffect(() => {
    if (!dropdownOpen || optionGroups.all.length === 0) {
      setActiveIndex(-1);
      return;
    }

    setActiveIndex((index) => (index >= optionGroups.all.length ? optionGroups.all.length - 1 : index));
  }, [dropdownOpen, optionGroups.all.length]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;

      setIsOpen(false);
      setActiveIndex(-1);
    };

    document.addEventListener("pointerdown", handlePointerDown, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (querySource !== "typed" || trimmedQuery.length < 3) {
      setPlaces([]);
      setPlacesLoading(false);
      setPlacesError(false);
      return;
    }

    const controller = new AbortController();
    let isCurrent = true;
    const timeoutId = window.setTimeout(() => {
      setPlacesLoading(true);
      setPlacesError(false);

      geocodeMumbai(trimmedQuery, { signal: controller.signal })
        .then((results) => {
          if (!isCurrent) return;
          setPlaces(results);
          setPlacesError(false);
        })
        .catch((error) => {
          if (!isCurrent || error?.name === "AbortError") return;
          setPlaces([]);
          setPlacesError(true);
        })
        .finally(() => {
          if (isCurrent) {
            setPlacesLoading(false);
          }
        });
    }, PLACES_DEBOUNCE_MS);

    return () => {
      isCurrent = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [querySource, trimmedQuery]);

  const selectOption = useCallback(
    (option: SearchOption) => {
      setQuery(option.label);
      setQuerySource("selection");
      setIsOpen(false);
      setActiveIndex(-1);
      setPlaces([]);
      setPlacesLoading(false);
      setPlacesError(false);

      if (option.kind === "road") {
        onSelectRoad(option.project.id);
      } else if (option.kind === "contractor") {
        onSelectContractor(option.name);
      } else {
        onSelectPlace(option.place);
      }
    },
    [onSelectContractor, onSelectPlace, onSelectRoad]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Ignore keydowns that belong to an in-flight IME composition, so committing
    // a candidate with Enter (or arrowing within it) does not move or pick options.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!hasQuery || optionGroups.all.length === 0) return;
      setIsOpen(true);
      setActiveIndex((index) => (index + 1) % optionGroups.all.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!hasQuery || optionGroups.all.length === 0) return;
      setIsOpen(true);
      setActiveIndex((index) => (index <= 0 ? optionGroups.all.length - 1 : index - 1));
      return;
    }

    if (event.key === "Enter" && dropdownOpen && activeOption) {
      event.preventDefault();
      selectOption(activeOption);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const clearQuery = () => {
    setQuery("");
    setQuerySource("clear");
    setIsOpen(false);
    setActiveIndex(-1);
    setPlaces([]);
    setPlacesLoading(false);
    setPlacesError(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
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
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Search roads, contractors, places"
        aria-autocomplete="list"
        aria-expanded={dropdownOpen}
        aria-controls={dropdownOpen ? listboxId : undefined}
        aria-activedescendant={activeOption?.id}
        placeholder="Search roads, contractors, places…"
        value={query}
        onFocus={() => {
          if (hasQuery) setIsOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setQuerySource("typed");
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className={`h-11 w-full border border-border bg-surface-elevated pl-9 text-sm text-text-primary shadow-ledger placeholder:text-text-muted transition-colors focus:border-civic focus:outline-none ${
          query ? "pr-10" : "pr-3"
        }`}
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clearQuery}
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center text-xl leading-none text-text-muted transition-colors hover:text-text-primary"
        >
          ×
        </button>
      )}

      {dropdownOpen && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-[1400] mt-1 max-h-[min(70dvh,28rem)] overflow-y-auto border border-border bg-surface shadow-ledger"
        >
          {optionGroups.roads.length > 0 && (
            <OptionGroup title="Roads">
              {optionGroups.roads.map((option) => (
                <RoadRow
                  key={option.id}
                  option={option}
                  currentTodayIST={currentTodayIST}
                  active={activeIndex === option.index}
                  onSelect={() => selectOption(option)}
                  onActive={() => setActiveIndex(option.index)}
                />
              ))}
            </OptionGroup>
          )}

          {optionGroups.contractors.length > 0 && (
            <OptionGroup title="Contractors">
              {optionGroups.contractors.map((option) => (
                <button
                  key={option.id}
                  id={option.id}
                  role="option"
                  type="button"
                  aria-selected={activeIndex === option.index}
                  onMouseEnter={() => setActiveIndex(option.index)}
                  onClick={() => selectOption(option)}
                  className={`flex min-h-11 w-full items-center px-3 py-2 text-left text-sm font-semibold text-text-primary transition-colors ${
                    activeIndex === option.index ? "bg-paper" : "hover:bg-paper"
                  }`}
                >
                  {option.name}
                </button>
              ))}
            </OptionGroup>
          )}

          {hasPlaceGroup && (
            <OptionGroup title="Places">
              {placesLoading && (
                <div className="min-h-11 px-3 py-3 text-sm font-medium text-text-muted">Searching places…</div>
              )}
              {placesError && (
                <div className="min-h-11 px-3 py-3 text-sm font-medium text-text-muted">
                  Place search unavailable
                </div>
              )}
              {optionGroups.places.map((option) => (
                <button
                  key={option.id}
                  id={option.id}
                  role="option"
                  type="button"
                  aria-selected={activeIndex === option.index}
                  onMouseEnter={() => setActiveIndex(option.index)}
                  onClick={() => selectOption(option)}
                  className={`min-h-11 w-full px-3 py-2.5 text-left transition-colors ${
                    activeIndex === option.index ? "bg-paper" : "hover:bg-paper"
                  }`}
                >
                  <span className="block truncate text-sm font-semibold text-text-primary">{option.place.name}</span>
                  {option.place.subtitle && (
                    <span className="mt-0.5 block truncate text-xs text-text-muted">{option.place.subtitle}</span>
                  )}
                </button>
              ))}
              {optionGroups.places.length > 0 && (
                <div className="border-t border-border-muted px-3 py-2 text-[11px] font-medium text-text-muted">
                  Places © OpenStreetMap contributors (Photon)
                </div>
              )}
            </OptionGroup>
          )}

          {showEmptyState && (
            <div className="px-3 py-4 text-sm font-medium leading-5 text-text-muted">
              No matching road, contractor, or place. Try a road name like &apos;S.V. Road&apos;, a contractor,
              or a locality.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OptionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-border-muted last:border-b-0">
      <div className="bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">
        {title}
      </div>
      {children}
    </div>
  );
}

function RoadRow({
  option,
  currentTodayIST,
  active,
  onSelect,
  onActive,
}: {
  option: RoadOption;
  currentTodayIST: string;
  active: boolean;
  onSelect: () => void;
  onActive: () => void;
}) {
  const project = option.project;
  const disruption = deriveDisruption(project, currentTodayIST);
  const statusLabel = getNavigatorStatusLabel(disruption, daysOverdue(project, currentTodayIST));
  const hasGeometry = project.hasGeometry && project.geometryIds.length > 0;

  return (
    <button
      id={option.id}
      role="option"
      type="button"
      aria-selected={active}
      onMouseEnter={onActive}
      onClick={onSelect}
      className={`min-h-11 w-full px-3 py-2.5 text-left transition-colors ${active ? "bg-paper" : "hover:bg-paper"}`}
    >
      <span className="block truncate text-sm font-semibold text-text-primary">{project.roadName}</span>
      <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
        <span>{project.ward ? `Ward ${project.ward}` : "Ward N/A"}</span>
        <span className="truncate">{project.contractor}</span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-text-secondary">
          <span className={`h-2 w-2 ${STATUS_DOT_CLASS[disruption]}`} aria-hidden="true" />
          {statusLabel}
        </span>
        {!hasGeometry && <span className="text-text-muted">not on map</span>}
      </span>
    </button>
  );
}

function getNavigatorStatusLabel(disruption: DisruptionStatus, overdueDays: number): string {
  if (disruption === "overdue") {
    return getStatusDisplayText(disruption, overdueDays);
  }

  return MAP_LEGEND_ITEMS.find((item) => item.key === disruption)?.label ?? getStatusDisplayText(disruption, 0);
}
