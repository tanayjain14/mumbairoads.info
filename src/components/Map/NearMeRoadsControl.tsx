"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import { Marker, useMap } from "react-leaflet";
import { daysOverdue, deriveDisruption } from "@/lib/data/derive";
import type { RoadSegment } from "@/lib/data/types";
import { wardToSlug } from "@/lib/data/ward-slug";
import { photonExtentToLeafletBounds, type PlaceTarget } from "@/lib/search/geocode";
import {
  inferWardFromNearestRoads,
  pointToMultiLineStringDistanceMeters,
  type LonLat,
  type WardInferenceRoad,
} from "./distance";
import { useLeafletInteractionContainment } from "./useLeafletInteractionContainment";

const SEARCH_RADIUS_METERS = 3_000;
const RESULT_LIMIT = 6;
const LOCATE_TIMEOUT_MS = 10_000;
const USER_ZOOM = 15;
const ROAD_ZOOM = 16;

// Fast pre-rejection box; the polygon below carries the real jurisdiction edge.
const GREATER_MUMBAI_BBOX = {
  minLng: 72.76,
  maxLng: 72.98,
  minLat: 18.88,
  maxLat: 19.28,
};

// Coarse Greater Mumbai (BMC) outline as [lng, lat] vertices: Mumbai island plus
// Salsette west of Thane Creek, north edge at Dahisar/Mulund. The eastern edge
// follows the creek so Mulund (72.95) is inside but Vashi/Thane across the water
// are not; calibrated so every road coordinate in roads.geojson falls inside.
const GREATER_MUMBAI_POLYGON: LonLat[] = [
  [72.76, 18.88],
  [72.76, 19.28],
  [72.9, 19.28],
  [72.9, 19.23],
  [72.98, 19.2],
  [72.98, 19.0],
  [72.9, 18.95],
  [72.9, 18.88],
];

const STATUS_META: Record<
  "overdue" | "active",
  { label: string; colorClass: string; dotClass: string }
> = {
  overdue: { label: "Overdue", colorClass: "text-accent-red", dotClass: "bg-accent-red" },
  active: { label: "Active", colorClass: "text-accent-green", dotClass: "bg-accent-green" },
};

const youAreHereIcon = L.divIcon({
  className: "",
  html: '<div class="you-are-here-marker"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

interface NearMeRoadsControlProps {
  segments: RoadSegment[];
  currentTodayIST: string;
  onProjectSelect: (projectId: string | null) => void;
  placeTarget?: PlaceTarget | null;
  onPlaceTargetDismiss?: () => void;
}

interface UserLocation {
  lat: number;
  lng: number;
}

interface ActivePoint extends UserLocation {
  label: string;
  markerLabel: string;
  source: "geolocation" | "place";
}

export interface NearbyRoad {
  projectId: string;
  roadName: string;
  distanceMeters: number;
  disruption: "overdue" | "active";
  locationWarning: "ward" | "stretch" | null;
  overdueDays: number;
  firstCoordinate: LonLat;
}

export interface NearbyPointResults {
  nearbyRoads: NearbyRoad[];
  inferredWard: string | null;
}

export default function NearMeRoadsControl(props: NearMeRoadsControlProps) {
  const map = useMap();
  const nearby = useNearbyRoads(map, props);
  const controlRef = useLeafletInteractionContainment<HTMLDivElement>();
  const { activePoint, isLocating, errorMessage } = nearby;

  const selectRoad = (road: NearbyRoad) => {
    map.flyTo([road.firstCoordinate[1], road.firstCoordinate[0]], ROAD_ZOOM, { duration: 0.8 });
    props.onProjectSelect(road.projectId);
  };

  return (
    <>
      {activePoint && (
        <Marker
          position={[activePoint.lat, activePoint.lng]}
          icon={youAreHereIcon}
          title={activePoint.markerLabel}
          alt={activePoint.markerLabel}
        />
      )}

      <div ref={controlRef} className="leaflet-top leaflet-right mr-3 mt-3">
        <div className="leaflet-control">
          <button
            type="button"
            aria-label="Find road works near me"
            onClick={nearby.locate}
            disabled={isLocating}
            className="map-control-card pressable flex min-h-11 min-w-11 items-center justify-center gap-2 bg-surface px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] text-text-secondary transition-colors hover:text-civic disabled:cursor-wait disabled:text-text-muted"
          >
            {isLocating ? <Spinner /> : <LocateIcon />}
            <span className="hidden lg:inline">Near me</span>
          </button>
        </div>
        {errorMessage && (
          <div className="leaflet-control map-control-card mt-2 max-w-56 px-3 py-2 text-xs font-semibold text-accent-red">
            {errorMessage}
          </div>
        )}
      </div>

      {nearby.panelOpen && activePoint && (
        <NearbyRoadsPanel
          label={activePoint.label}
          inferredWard={nearby.inferredWard}
          nearbyRoads={nearby.nearbyRoads}
          onDismiss={nearby.dismissResults}
          onSelectRoad={selectRoad}
        />
      )}
    </>
  );
}

/** Nearest-road results for the user's location or a searched place, and the locate action. */
function useNearbyRoads(
  map: L.Map,
  { segments, currentTodayIST, placeTarget = null, onPlaceTargetDismiss }: NearMeRoadsControlProps
) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activePoint, setActivePoint] = useState<ActivePoint | null>(null);
  const [nearbyRoads, setNearbyRoads] = useState<NearbyRoad[]>([]);
  const [inferredWard, setInferredWard] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const clearResults = useCallback(() => {
    setPanelOpen(false);
    setActivePoint(null);
    setNearbyRoads([]);
    setInferredWard(null);
  }, []);

  const showResultsForPoint = useCallback(
    ({ lat, lng, label, markerLabel, source, extent, zoom }: ActivePoint & { extent?: PlaceTarget["extent"]; zoom: number }) => {
      const results = getNearestRoadResults({ point: [lng, lat], segments, currentTodayIST });

      setActivePoint({ lat, lng, label, markerLabel, source });
      setNearbyRoads(results.nearbyRoads);
      setInferredWard(results.inferredWard);
      setPanelOpen(true);
      setErrorMessage(null);

      if (extent) {
        map.fitBounds(photonExtentToLeafletBounds(extent), { padding: [48, 48], maxZoom: 16 });
      } else {
        map.flyTo([lat, lng], zoom, { duration: 0.8 });
      }
    },
    [currentTodayIST, map, segments]
  );

  useEffect(() => {
    if (!placeTarget) {
      setActivePoint((point) => {
        if (point?.source !== "place") return point;
        setPanelOpen(false);
        setNearbyRoads([]);
        setInferredWard(null);
        return null;
      });
      return;
    }

    showResultsForPoint({
      lat: placeTarget.lat,
      lng: placeTarget.lng,
      label: placeTarget.label,
      markerLabel: placeTarget.label,
      source: "place",
      extent: placeTarget.extent,
      zoom: 16,
    });
  }, [placeTarget, showResultsForPoint]);

  const dismissResults = useCallback(() => {
    const wasPlaceResult = activePoint?.source === "place";
    clearResults();
    if (wasPlaceResult) onPlaceTargetDismiss?.();
  }, [activePoint?.source, clearResults, onPlaceTargetDismiss]);

  const { isLocating, locate } = useGeolocation({
    onStart: () => {
      if (placeTarget) onPlaceTargetDismiss?.();
      setErrorMessage(null);
    },
    onLocated: (location) =>
      showResultsForPoint({ ...location, label: "Near me", markerLabel: "You are here", source: "geolocation", zoom: USER_ZOOM }),
    onError: (message) => {
      setErrorMessage(message);
      clearResults();
    },
  });

  return { isLocating, errorMessage, activePoint, nearbyRoads, inferredWard, panelOpen, locate, dismissResults };
}

/** One browser geolocation request at a time, limited to Greater Mumbai. */
function useGeolocation({
  onStart,
  onLocated,
  onError,
}: {
  onStart: () => void;
  onLocated: (location: UserLocation) => void;
  onError: (message: string) => void;
}) {
  const [isLocating, setIsLocating] = useState(false);

  const finish = (outcome: () => void) => {
    outcome();
    setIsLocating(false);
  };

  const locate = () => {
    if (isLocating) return;
    onStart();
    if (!("geolocation" in navigator)) {
      onError("Couldn't get your location");
      return;
    }

    setIsLocating(true);
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = { lat: position.coords.latitude, lng: position.coords.longitude };
          finish(() =>
            isInsideGreaterMumbai(location) ? onLocated(location) : onError("You appear to be outside Mumbai")
          );
        },
        (error) => finish(() => onError(getGeolocationErrorMessage(error))),
        { enableHighAccuracy: true, timeout: LOCATE_TIMEOUT_MS, maximumAge: 30_000 }
      );
    } catch {
      finish(() => onError("Couldn't get your location"));
    }
  };

  return { isLocating, locate };
}

function NearbyRoadsPanel({
  label,
  inferredWard,
  nearbyRoads,
  onDismiss,
  onSelectRoad,
}: {
  label: string;
  inferredWard: string | null;
  nearbyRoads: NearbyRoad[];
  onDismiss: () => void;
  onSelectRoad: (road: NearbyRoad) => void;
}) {
  const panelRef = useLeafletInteractionContainment<HTMLElement>();

  return (
    <div className="near-roads-overlay pointer-events-none absolute inset-3 z-1100 flex flex-col justify-end md:bottom-16 md:left-auto md:w-80">
      <section
        ref={panelRef}
        aria-label="Nearest road works"
        className="map-control-card pointer-events-auto flex min-h-0 max-h-[44dvh] flex-col overflow-y-auto overscroll-contain bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-2.5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-civic">{label}</div>
            <h2 className="truncate text-sm font-extrabold leading-tight text-text-primary">Nearest road works</h2>
          </div>
          <button
            type="button"
            aria-label="Close nearest roads"
            onClick={onDismiss}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-border bg-surface-elevated text-text-muted shadow-ledger transition-colors hover:text-text-primary"
          >
            <CloseIcon />
          </button>
        </div>

        {inferredWard && (
          <div className="border-b border-border-muted px-3 py-2 text-xs font-medium text-text-secondary">
            You appear to be in{" "}
            <Link
              href={`/ward/${wardToSlug(inferredWard)}`}
              className="font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              Ward {inferredWard}
            </Link>{" "}
            <span className="text-text-muted">based on the nearest mapped roads</span>
          </div>
        )}

        {nearbyRoads.length === 0 ? (
          <div className="px-3 py-4 text-sm font-medium text-text-secondary">
            No mapped active or overdue projects within 3 km. Projects without a location cannot appear here.
          </div>
        ) : (
          <ol className="max-h-[32dvh] overflow-y-auto overscroll-contain [touch-action:pan-y]">
            {nearbyRoads.map((road) => (
              <NearbyRoadRow key={road.projectId} road={road} onSelect={() => onSelectRoad(road)} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function NearbyRoadRow({ road, onSelect }: { road: NearbyRoad; onSelect: () => void }) {
  const status = STATUS_META[road.disruption];

  return (
    <li className="border-b border-border-muted last:border-b-0">
      <button
        type="button"
        onClick={onSelect}
        className="grid min-h-14 w-full grid-cols-[1fr_auto] gap-3 px-3 py-2.5 text-left transition-colors hover:bg-paper focus:bg-paper focus:outline-hidden"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-text-primary">{road.roadName}</span>
          {road.locationWarning && (
            <span className="block text-xs text-accent-orange">
              {road.locationWarning === "ward" ? "Location uncertain: outside the listed ward on an older map." : "Mapped stretch uncertain"}
            </span>
          )}
          <span className={`mt-1 flex items-center gap-1.5 text-xs font-bold ${status.colorClass}`}>
            <span className={`h-2 w-2 ${status.dotClass}`} aria-hidden="true" />
            {status.label}
            {road.overdueDays > 0 && <span className="text-accent-red">{road.overdueDays}d overdue</span>}
          </span>
        </span>
        <span className="self-center whitespace-nowrap font-mono text-xs font-bold text-text-secondary">
          {formatDistance(road.distanceMeters)}
          {road.locationWarning && <span className="block font-sans font-medium">to map line</span>}
        </span>
      </button>
    </li>
  );
}

export function getNearestRoadResults({
  point,
  segments,
  currentTodayIST,
}: {
  point: LonLat;
  segments: RoadSegment[];
  currentTodayIST: string;
}): NearbyPointResults {
  const wardCandidates: WardInferenceRoad[] = [];
  const nearestByProject = new Map<string, NearbyRoad>();

  // Ignore disputed ward assignments, but include finished roads and those outside the filters.
  for (const { project, coordinates, outsideWard } of segments) {
    if (!project) continue;
    const distanceMeters = pointToMultiLineStringDistanceMeters(point, coordinates);
    if (!outsideWard) wardCandidates.push({ distanceMeters, ward: project.ward });
    if (!Number.isFinite(distanceMeters) || distanceMeters > SEARCH_RADIUS_METERS) continue;

    const disruption = deriveDisruption(project, currentTodayIST);
    if (disruption !== "overdue" && disruption !== "active") continue;

    const firstCoordinate = getFirstCoordinate(coordinates);
    if (!firstCoordinate) continue;

    const previous = nearestByProject.get(project.id);
    if (previous && previous.distanceMeters <= distanceMeters) continue;

    nearestByProject.set(project.id, {
      projectId: project.id,
      roadName: project.roadName,
      locationWarning: outsideWard ? "ward" : project.geometryWarning ? "stretch" : null,
      distanceMeters,
      disruption,
      overdueDays: daysOverdue(project, currentTodayIST),
      firstCoordinate,
    });
  }

  return {
    nearbyRoads: Array.from(nearestByProject.values())
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, RESULT_LIMIT),
    inferredWard: inferWardFromNearestRoads(wardCandidates),
  };
}

function getFirstCoordinate(coordinates: number[][][]): LonLat | null {
  for (const line of coordinates) {
    for (const coordinate of line) {
      const [lng, lat] = coordinate;
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        return [lng, lat];
      }
    }
  }

  return null;
}

export function isInsideGreaterMumbai(location: UserLocation): boolean {
  if (
    location.lng < GREATER_MUMBAI_BBOX.minLng ||
    location.lng > GREATER_MUMBAI_BBOX.maxLng ||
    location.lat < GREATER_MUMBAI_BBOX.minLat ||
    location.lat > GREATER_MUMBAI_BBOX.maxLat
  ) {
    return false;
  }

  return pointInPolygon(location, GREATER_MUMBAI_POLYGON);
}

function pointInPolygon({ lng, lat }: UserLocation, polygon: LonLat[]): boolean {
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const straddlesLat = yi > lat !== yj > lat;
    if (straddlesLat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  return inside;
}

function getGeolocationErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location permission denied";
  }

  if (error.code === error.TIMEOUT) {
    return "Couldn't get your location";
  }

  return "Couldn't get your location";
}

function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1_000) {
    return `${Math.round(distanceMeters)} m`;
  }

  return `${(distanceMeters / 1_000).toFixed(1)} km`;
}

function Spinner() {
  return (
    <span
      className="h-4 w-4 animate-spin rounded-full border-2 border-border-muted border-t-civic"
      aria-hidden="true"
    />
  );
}

function LocateIcon() {
  return (
    <svg className="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v3m0 12v3m9-9h-3M6 12H3" />
      <circle cx="12" cy="12" r="5" strokeWidth="2" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
