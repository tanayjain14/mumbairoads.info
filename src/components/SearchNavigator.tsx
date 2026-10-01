"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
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
  const [{ text: query, source: querySource }, setQuery] = useState<{ text: string; source: QuerySource }>({
    text: "",
    source: "clear",
  });
  const [isOpen, setIsOpen] = useState(false);
  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const placeSearch = usePlaceSearch(trimmedQuery, querySource);

  const optionGroups = useSearchOptions(listboxId, projects, contractors, query, placeSearch.places);
  const optionCount = optionGroups.all.length;
  const dropdownOpen = isOpen && hasQuery;
  const { activeIndex, setActiveIndex, moveActive } = useActiveOption(optionCount, dropdownOpen);
  const activeOption = activeIndex >= 0 ? optionGroups.all[activeIndex] : undefined;

  const close = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, [setActiveIndex]);
  useOutsidePointerDown(rootRef, isOpen, close);

  const { reset: resetPlaces } = placeSearch;
  const selectOption = useCallback(
    (option: SearchOption) => {
      setQuery({ text: option.label, source: "selection" });
      close();
      resetPlaces();

      if (option.kind === "road") onSelectRoad(option.project.id);
      else if (option.kind === "contractor") onSelectContractor(option.name);
      else onSelectPlace(option.place);
    },
    [close, onSelectContractor, onSelectPlace, onSelectRoad, resetPlaces]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const action = listboxKeyAction(event, hasQuery && optionCount > 0, dropdownOpen && activeOption !== undefined);
    if (!action) return;

    event.preventDefault();
    if (action === "close") close();
    else if (action === "select" && activeOption) selectOption(activeOption);
    else if (action === "next" || action === "previous") {
      setIsOpen(true);
      moveActive(action === "next" ? 1 : -1);
    }
  };

  const clearQuery = () => {
    setQuery({ text: "", source: "clear" });
    close();
    resetPlaces();
    inputRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
      <SearchInput
        inputRef={inputRef}
        query={query}
        listboxId={listboxId}
        dropdownOpen={dropdownOpen}
        activeOptionId={activeOption?.id}
        onFocus={() => setIsOpen(hasQuery)}
        onChange={(value) => {
          setQuery({ text: value, source: "typed" });
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        onClear={clearQuery}
      />

      {dropdownOpen && (
        <SearchListbox
          id={listboxId}
          optionGroups={optionGroups}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onSelect={selectOption}
          currentTodayIST={currentTodayIST}
          placesLoading={placeSearch.loading}
          placesError={placeSearch.error}
          showEmptyState={trimmedQuery.length >= 2 && optionCount === 0 && !placeSearch.loading && !placeSearch.error}
        />
      )}
    </div>
  );
}

type ListboxKeyAction = "next" | "previous" | "select" | "close" | "swallow";

function listboxKeyAction(
  event: KeyboardEvent<HTMLInputElement>,
  canMove: boolean,
  canSelect: boolean
): ListboxKeyAction | null {
  // Ignore keydowns that belong to an in-flight IME composition, so committing
  // a candidate with Enter (or arrowing within it) does not move or pick options.
  if (event.nativeEvent.isComposing || event.keyCode === 229) return null;

  switch (event.key) {
    case "ArrowDown":
      return canMove ? "next" : "swallow";
    case "ArrowUp":
      return canMove ? "previous" : "swallow";
    case "Enter":
      return canSelect ? "select" : null;
    case "Escape":
      return "close";
    default:
      return null;
  }
}

/** Keyboard-highlighted option, wrapping at both ends and reset when the list closes or shrinks. */
function useActiveOption(optionCount: number, listOpen: boolean) {
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!listOpen || optionCount === 0) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex((index) => (index >= optionCount ? optionCount - 1 : index));
  }, [listOpen, optionCount]);

  const moveActive = useCallback(
    (step: 1 | -1) => {
      setActiveIndex((index) => (index < 0 && step < 0 ? optionCount - 1 : (index + step + optionCount) % optionCount));
    },
    [optionCount]
  );

  return { activeIndex, setActiveIndex, moveActive };
}

function SearchInput({
  inputRef,
  query,
  listboxId,
  dropdownOpen,
  activeOptionId,
  onFocus,
  onChange,
  onKeyDown,
  onClear,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  listboxId: string;
  dropdownOpen: boolean;
  activeOptionId: string | undefined;
  onFocus: () => void;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onClear: () => void;
}) {
  return (
    <>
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
        aria-activedescendant={activeOptionId}
        placeholder="Search roads, contractors, places…"
        value={query}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className={`h-11 w-full border border-border bg-surface-elevated pl-9 text-sm text-text-primary shadow-ledger placeholder:text-text-muted transition-colors focus:border-civic focus:outline-hidden ${
          query ? "pr-10" : "pr-3"
        }`}
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={onClear}
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center text-xl leading-none text-text-muted transition-colors hover:text-text-primary"
        >
          ×
        </button>
      )}
    </>
  );
}

type QuerySource = "typed" | "selection" | "clear";

/** Debounced Photon place lookup for typed queries of three or more characters. */
function usePlaceSearch(trimmedQuery: string, querySource: QuerySource) {
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const reset = useCallback(() => {
    setPlaces([]);
    setLoading(false);
    setError(false);
  }, []);

  useEffect(() => {
    if (querySource !== "typed" || trimmedQuery.length < 3) {
      reset();
      return;
    }

    const controller = new AbortController();
    let isCurrent = true;
    const timeoutId = window.setTimeout(() => {
      setLoading(true);
      setError(false);

      geocodeMumbai(trimmedQuery, { signal: controller.signal })
        .then((results) => {
          if (!isCurrent) return;
          setPlaces(results);
          setError(false);
        })
        .catch((cause) => {
          if (!isCurrent || cause?.name === "AbortError") return;
          setPlaces([]);
          setError(true);
        })
        .finally(() => {
          if (isCurrent) setLoading(false);
        });
    }, PLACES_DEBOUNCE_MS);

    return () => {
      isCurrent = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [querySource, trimmedQuery, reset]);

  return { places, loading, error, reset };
}

function useOutsidePointerDown(rootRef: RefObject<HTMLElement | null>, active: boolean, onOutside: () => void) {
  useEffect(() => {
    if (!active) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || rootRef.current?.contains(target)) return;
      onOutside();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [active, onOutside, rootRef]);
}

function useSearchOptions(
  listboxId: string,
  projects: readonly Project[],
  contractors: readonly string[],
  query: string,
  places: readonly PlaceResult[]
): OptionGroups {
  const roadMatches = useMemo(() => searchRoads(projects, query, ROAD_LIMIT), [projects, query]);
  const contractorMatches = useMemo(() => searchContractors(contractors, query, CONTRACTOR_LIMIT), [contractors, query]);
  return useMemo(
    () => buildOptionGroups(listboxId, roadMatches, contractorMatches, places),
    [contractorMatches, listboxId, places, roadMatches]
  );
}

/** Options are indexed in display order (roads, contractors, places) for keyboard navigation. */
function buildOptionGroups(
  listboxId: string,
  roads: readonly Project[],
  contractorNames: readonly string[],
  places: readonly PlaceResult[]
): OptionGroups {
  const optionId = (index: number) => `${listboxId}-option-${index}`;
  const roadOptions: RoadOption[] = roads.map((project, index) => ({
    kind: "road",
    id: optionId(index),
    index,
    label: project.roadName,
    project,
  }));
  const contractorOptions: ContractorOption[] = contractorNames.map((name, offset) => {
    const index = roadOptions.length + offset;
    return { kind: "contractor", id: optionId(index), index, label: name, name };
  });
  const placeOptions: PlaceOption[] = places.map((place, offset) => {
    const index = roadOptions.length + contractorOptions.length + offset;
    return { kind: "place", id: optionId(index), index, label: place.name, place };
  });

  return {
    roads: roadOptions,
    contractors: contractorOptions,
    places: placeOptions,
    all: [...roadOptions, ...contractorOptions, ...placeOptions],
  };
}

function SearchListbox({
  id,
  optionGroups,
  activeIndex,
  onActiveIndexChange,
  onSelect,
  currentTodayIST,
  placesLoading,
  placesError,
  showEmptyState,
}: {
  id: string;
  optionGroups: OptionGroups;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: SearchOption) => void;
  currentTodayIST: string;
  placesLoading: boolean;
  placesError: boolean;
  showEmptyState: boolean;
}) {
  const hasPlaceGroup = placesLoading || placesError || optionGroups.places.length > 0;
  const optionClass = (option: OptionBase, layout: string) =>
    `${layout} transition-colors ${activeIndex === option.index ? "bg-paper" : "hover:bg-paper"}`;

  return (
    <div
      id={id}
      role="listbox"
      className="absolute left-0 right-0 top-full z-1400 mt-1 max-h-[min(70dvh,28rem)] overflow-y-auto border border-border bg-surface shadow-ledger"
    >
      {optionGroups.roads.length > 0 && (
        <OptionGroup title="Roads">
          {optionGroups.roads.map((option) => (
            <RoadRow
              key={option.id}
              option={option}
              currentTodayIST={currentTodayIST}
              active={activeIndex === option.index}
              onSelect={() => onSelect(option)}
              onActive={() => onActiveIndexChange(option.index)}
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
              onMouseEnter={() => onActiveIndexChange(option.index)}
              onClick={() => onSelect(option)}
              className={optionClass(option, "flex min-h-11 w-full items-center px-3 py-2 text-left text-sm font-semibold text-text-primary")}
            >
              {option.name}
            </button>
          ))}
        </OptionGroup>
      )}

      {hasPlaceGroup && (
        <PlaceOptions
          options={optionGroups.places}
          loading={placesLoading}
          error={placesError}
          optionClass={optionClass}
          onActiveIndexChange={onActiveIndexChange}
          onSelect={onSelect}
          activeIndex={activeIndex}
        />
      )}

      {showEmptyState && (
        <div className="px-3 py-4 text-sm font-medium leading-5 text-text-muted">
          No matching road, contractor, or place. Try a road name like &apos;S.V. Road&apos;, a contractor, or a
          locality.
        </div>
      )}
    </div>
  );
}

function PlaceOptions({
  options,
  loading,
  error,
  activeIndex,
  optionClass,
  onActiveIndexChange,
  onSelect,
}: {
  options: PlaceOption[];
  loading: boolean;
  error: boolean;
  activeIndex: number;
  optionClass: (option: OptionBase, layout: string) => string;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: SearchOption) => void;
}) {
  return (
    <OptionGroup title="Places">
      {loading && <div className="min-h-11 px-3 py-3 text-sm font-medium text-text-muted">Searching places…</div>}
      {error && <div className="min-h-11 px-3 py-3 text-sm font-medium text-text-muted">Place search unavailable</div>}
      {options.map((option) => (
        <button
          key={option.id}
          id={option.id}
          role="option"
          type="button"
          aria-selected={activeIndex === option.index}
          onMouseEnter={() => onActiveIndexChange(option.index)}
          onClick={() => onSelect(option)}
          className={optionClass(option, "min-h-11 w-full px-3 py-2.5 text-left")}
        >
          <span className="block truncate text-sm font-semibold text-text-primary">{option.place.name}</span>
          {option.place.subtitle && (
            <span className="mt-0.5 block truncate text-xs text-text-muted">{option.place.subtitle}</span>
          )}
        </button>
      ))}
      {options.length > 0 && (
        <div className="border-t border-border-muted px-3 py-2 text-[11px] font-medium text-text-muted">
          Places © OpenStreetMap contributors (Photon)
        </div>
      )}
    </OptionGroup>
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
