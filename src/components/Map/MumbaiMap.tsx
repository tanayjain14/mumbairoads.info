"use client";

import { useCallback, useEffect, useMemo, useRef, useState, memo } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import type { Feature, Geometry, GeoJsonObject, Position } from "geojson";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { daysOverdue, deriveDisruption } from "@/lib/data/derive";
import { applyFilters, getFilterKeyParts, isFilterActive } from "@/lib/data/filter";
import { loadRoadsGeoJson } from "@/lib/data/load";
import type { DisruptionStatus, FilterState, Project, RoadFeatureProps, RoadsGeoJson } from "@/lib/data/types";
import { formatBmcDate } from "@/lib/format";
import type { PlaceTarget } from "@/lib/search/geocode";
import NearMeRoadsControl from "./NearMeRoadsControl";
import { isRoadFeatureVisible } from "./roadVisibility";
import { getStatusDisplayText, MAP_LEGEND_ITEMS } from "./statusLabels";
import { useLeafletInteractionContainment } from "./useLeafletInteractionContainment";

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const MUMBAI_CENTER: [number, number] = [19.076, 72.8777]; // Leaflet uses [lat, lng]
const MUMBAI_BOUNDS: [[number, number], [number, number]] = [
  [18.8, 72.7],
  [19.4, 73.2],
];

type Theme = "dark" | "light";
type RoadVisual = { color: string; weight: number; opacity: number };
type RoadVisuals = Record<DisruptionStatus | "unmatched", RoadVisual>;

const TILE_URLS: Record<Theme, string> = {
  dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  light: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
};

const ROAD_VISUAL_TOKENS: Record<
  DisruptionStatus | "unmatched",
  { cssVar: string; fallback: Record<Theme, string>; weight: number; opacity: number }
> = {
  overdue: { cssVar: "--status-overdue", fallback: { dark: "#ff5347", light: "#c92f2a" }, weight: 6, opacity: 1 },
  awaiting_closeout: { cssVar: "--status-awaiting-closeout", fallback: { dark: "#6aa9e0", light: "#2f6fb0" }, weight: 3, opacity: 0.9 },
  neglected: { cssVar: "--status-neglected", fallback: { dark: "#ff9a2f", light: "#b95500" }, weight: 5, opacity: 1 },
  active: { cssVar: "--status-active", fallback: { dark: "#3ddc84", light: "#117a41" }, weight: 3.5, opacity: 0.95 },
  completed: { cssVar: "--status-completed", fallback: { dark: "#5f8a86", light: "#2f7672" }, weight: 2, opacity: 0.6 },
  on_hold: { cssVar: "--status-on-hold", fallback: { dark: "#f0d64a", light: "#867600" }, weight: 3.5, opacity: 0.95 },
  unmatched: { cssVar: "--status-unmatched", fallback: { dark: "#6b6157", light: "#6f665c" }, weight: 1.25, opacity: 0.28 },
};

const SELECTED_ROAD_HIGHLIGHT: Record<Theme, string> = {
  dark: "#7dd3fc",
  light: "#1d4ed8",
};

interface MumbaiMapProps {
  onProjectSelect: (projectId: string | null) => void;
  filters: FilterState;
  projects: Project[];
  projectById: Map<string, Project>;
  currentTodayIST: string;
  selectedProjectId?: string | null;
  placeTarget?: PlaceTarget | null;
  onPlaceTargetDismiss?: () => void;
}

interface RoadsLayerProps extends MumbaiMapProps {
  roadVisuals: RoadVisuals;
  theme: Theme;
}

function RoadsLayer({
  onProjectSelect,
  filters,
  projects,
  projectById,
  currentTodayIST,
  selectedProjectId,
  placeTarget,
  onPlaceTargetDismiss,
  roadVisuals,
  theme,
}: RoadsLayerProps) {
  const map = useMap();
  const [roadsData, setRoadsData] = useState<RoadsGeoJson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const lastFittedProjectIdRef = useRef<string | null>(null);
  const errorControlRef = useLeafletInteractionContainment<HTMLDivElement>();
  const roadsLoadedControlRef = useLeafletInteractionContainment<HTMLDivElement>();
  const loadControllerRef = useRef<AbortController | null>(null);

  const loadRoads = useCallback(() => {
    loadControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;
    setError(null);

    loadRoadsGeoJson({ signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setRoadsData(data);
        setError(null);
        setDataVersion((version) => version + 1);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load road geometry");
      });
  }, []);

  useEffect(() => {
    loadRoads();
    return () => loadControllerRef.current?.abort();
  }, [loadRoads]);

  // One automatic re-attempt whenever the browser regains connectivity mid-error.
  useEffect(() => {
    if (!error) return;
    const handleOnline = () => loadRoads();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [error, loadRoads]);

  const visibleProjectIds = useMemo(() => {
    return new Set(applyFilters(projects, filters, currentTodayIST).map((project) => project.id));
  }, [projects, filters, currentTodayIST]);

  const hasActiveFilters = isFilterActive(filters);

  const filteredRoadsData = useMemo(() => {
    if (!roadsData) return null;

    return {
      ...roadsData,
      features: roadsData.features.filter((feature) =>
        isRoadFeatureVisible({
          projectId: feature.properties.projectId,
          selectedProjectId,
          visibleProjectIds,
          hasActiveFilters,
        })
      ),
    };
  }, [roadsData, visibleProjectIds, hasActiveFilters, selectedProjectId]);

  const filterKey = useMemo(
    () =>
      [
        dataVersion,
        currentTodayIST,
        selectedProjectId ?? "none",
        ...Object.values(getFilterKeyParts(filters)),
        theme,
      ].join(":"),
    [dataVersion, currentTodayIST, filters, selectedProjectId, theme]
  );

  const getProject = (props: RoadFeatureProps): Project | null => {
    if (!props.projectId) return null;
    return projectById.get(props.projectId) ?? null;
  };

  const getRoadVisual = (project: Project | null) => {
    if (!project) return roadVisuals.unmatched;
    return roadVisuals[deriveDisruption(project, currentTodayIST)];
  };

  const getStatusColor = (disruption: DisruptionStatus | null) => {
    return disruption ? roadVisuals[disruption].color : roadVisuals.unmatched.color;
  };

  const getDisplayVisual = (project: Project | null) => {
    const visual = getRoadVisual(project);
    if (!project || project.id !== selectedProjectId) return visual;

    return {
      color: SELECTED_ROAD_HIGHLIGHT[theme],
      weight: Math.max(visual.weight + 3, 7),
      opacity: 1,
    };
  };

  const style = (feature: Feature<Geometry, RoadFeatureProps> | undefined) => {
    const project = feature?.properties ? getProject(feature.properties) : null;
    const visual = getDisplayVisual(project);

    return {
      color: visual.color,
      weight: visual.weight,
      opacity: visual.opacity,
      lineCap: "round" as const,
      lineJoin: "round" as const,
    };
  };

  const onEachFeature = (feature: Feature<Geometry, RoadFeatureProps>, layer: L.Layer) => {
    const project = getProject(feature.properties);
    const disruption = project ? deriveDisruption(project, currentTodayIST) : null;
    const visual = getDisplayVisual(project);
    const overdueDays = project ? daysOverdue(project, currentTodayIST) : 0;
    const statusText = getStatusDisplayText(disruption, overdueDays);
    const statusColor = getStatusColor(disruption);
    const endDateStr = project?.endDate ? formatBmcDate(project.endDate).label : "";

    const safeName = escapeHtml(project?.roadName ?? "Unmatched road segment");
    const safeWard = escapeHtml(project?.ward ?? "N/A");
    const safeContractor = escapeHtml(project?.contractorRaw || project?.contractor || "No contractor assigned");
    const lengthKm = project?.lengthM ? project.lengthM / 1000 : null;

    layer.bindTooltip(`
      <div class="road-tooltip-body">
        <strong class="road-tooltip-title">${safeName}</strong>
        <div class="road-tooltip-meta">Ward ${safeWard}${lengthKm ? `, ${lengthKm.toFixed(2)} km` : ""}</div>
        <div class="road-tooltip-rule">
          <span style="color: ${statusColor}; font-weight: 700;">${statusText}</span>
        </div>
        ${project?.endDate ? `<div class="road-tooltip-meta">Expected: ${endDateStr}</div>` : ""}
        <div class="road-tooltip-contractor">${safeContractor}</div>
      </div>
    `, { sticky: true, opacity: 1, className: "road-tooltip" });

    layer.on("click", () => {
      onProjectSelect(project?.id ?? null);
    });

    layer.on("mouseover", (e) => {
      (e.target as L.Path).setStyle({ weight: Math.max(visual.weight + 1.5, 4), opacity: 1 });
    });
    layer.on("mouseout", (e) => {
      (e.target as L.Path).setStyle({
        weight: visual.weight,
        opacity: visual.opacity,
      });
    });
  };

  useEffect(() => {
    if (!selectedProjectId) {
      lastFittedProjectIdRef.current = null;
      return;
    }

    if (!roadsData || lastFittedProjectIdRef.current === selectedProjectId) return;

    lastFittedProjectIdRef.current = selectedProjectId;
    const bounds = getProjectFeatureBounds(roadsData.features, selectedProjectId);
    if (!bounds) return;

    map.fitBounds(bounds, {
      padding: [48, 48],
      maxZoom: 16,
    });
  }, [map, roadsData, selectedProjectId]);

  if (error) {
    return (
      <div ref={errorControlRef} className="leaflet-top leaflet-left mt-20 ml-3">
        <div className="leaflet-control map-control-card px-3 py-2 text-xs font-semibold text-accent-red">
          <div>{error}</div>
          <button
            type="button"
            onClick={loadRoads}
            className="pressable mt-2 border border-border bg-surface px-2 py-1 text-xs font-semibold text-text-primary transition-colors hover:bg-paper"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!roadsData || !filteredRoadsData) {
    return null;
  }

  return (
    <>
      <GeoJSON
        key={filterKey}
        data={filteredRoadsData as GeoJsonObject}
        style={style}
        onEachFeature={onEachFeature}
      />
      <NearMeRoadsControl
        roadsData={roadsData}
        projectById={projectById}
        currentTodayIST={currentTodayIST}
        onProjectSelect={onProjectSelect}
        placeTarget={placeTarget}
        onPlaceTargetDismiss={onPlaceTargetDismiss}
      />
      <div ref={roadsLoadedControlRef} className="roads-loaded-control leaflet-bottom leaflet-right mb-8 mr-3">
        <div className="leaflet-control map-control-card px-3 py-2 font-mono text-xs text-text-muted">
          {filteredRoadsData.features.length.toLocaleString("en-IN")} road segments shown
        </div>
      </div>
    </>
  );
}

function MumbaiMap(props: MumbaiMapProps) {
  const [mounted, setMounted] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const theme = useHtmlTheme();
  const roadVisuals = useMemo(() => getRoadVisuals(theme), [theme]);
  const { filters } = props;
  const legendRef = useLeafletInteractionContainment<HTMLDivElement>();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-paper">
        <div className="border border-border bg-surface px-5 py-4 text-center shadow-ledger">
          <div className="mx-auto h-2 w-24 animate-pulse bg-civic" />
          <div className="mt-3 text-sm font-medium text-text-secondary">Loading map</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={MUMBAI_CENTER}
        zoom={11}
        maxBounds={MUMBAI_BOUNDS}
        preferCanvas
        style={{ height: "100%", width: "100%", background: "var(--map-background)" }}
      >
        <TileLayer
          key={theme}
          url={TILE_URLS[theme]}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
        />
        <RoadsLayer {...props} roadVisuals={roadVisuals} theme={theme} />
      </MapContainer>

      {isFilterActive(filters) && (
        <div className="absolute left-1/2 top-3 z-map -translate-x-1/2 border border-border bg-surface px-3 py-1.5 shadow-ledger">
          <span className="text-xs font-semibold text-civic">Filtered view</span>
        </div>
      )}

      <div ref={legendRef} className="absolute bottom-3 left-3 z-map max-w-[calc(100%-1.5rem)]">
        <div className="map-control-card bg-surface">
          <button
            type="button"
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen((open) => !open)}
            className="flex min-h-11 w-full items-center justify-between gap-4 px-3 py-2 text-left text-xs font-semibold uppercase tracking-[0.12em] text-text-secondary"
          >
            <span>Disruption status</span>
            <span className="text-civic">{legendOpen ? "Hide" : "Show"}</span>
          </button>
          {legendOpen && (
            <div className="space-y-2 border-t border-border-muted px-3 py-3">
              {MAP_LEGEND_ITEMS.map((item) => (
                <LegendRow key={item.key} visual={roadVisuals[item.key]} label={item.label} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LegendRow({ visual, label }: { visual: RoadVisual; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-5"
        style={{
          height: `${Math.max(visual.weight, 2)}px`,
          backgroundColor: visual.color,
          opacity: visual.opacity,
        }}
      />
      <span className="text-xs text-text-secondary">{label}</span>
    </div>
  );
}

function getProjectFeatureBounds(
  features: readonly Feature<Geometry, RoadFeatureProps>[],
  projectId: string
): L.LatLngBounds | null {
  const bounds = L.latLngBounds([] as L.LatLngExpression[]);

  for (const feature of features) {
    if (feature.properties.projectId !== projectId) continue;
    extendGeometryBounds(bounds, feature.geometry);
  }

  return bounds.isValid() ? bounds : null;
}

function extendGeometryBounds(bounds: L.LatLngBounds, geometry: Geometry) {
  switch (geometry.type) {
    case "Point":
      extendPositionBounds(bounds, geometry.coordinates);
      break;
    case "MultiPoint":
    case "LineString":
      extendLineBounds(bounds, geometry.coordinates);
      break;
    case "MultiLineString":
    case "Polygon":
      for (const line of geometry.coordinates) {
        extendLineBounds(bounds, line);
      }
      break;
    case "MultiPolygon":
      for (const polygon of geometry.coordinates) {
        for (const line of polygon) {
          extendLineBounds(bounds, line);
        }
      }
      break;
    case "GeometryCollection":
      for (const childGeometry of geometry.geometries) {
        extendGeometryBounds(bounds, childGeometry);
      }
      break;
  }
}

function extendLineBounds(bounds: L.LatLngBounds, line: Position[]) {
  for (const position of line) {
    extendPositionBounds(bounds, position);
  }
}

function extendPositionBounds(bounds: L.LatLngBounds, position: Position) {
  const [lng, lat] = position;
  if (typeof lat === "number" && typeof lng === "number") {
    bounds.extend([lat, lng]);
  }
}

function readThemeFromDom(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

function useHtmlTheme(): Theme {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const root = document.documentElement;
    const syncTheme = () => setTheme(readThemeFromDom());
    syncTheme();

    if (typeof MutationObserver === "undefined") return;

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });

    return () => observer.disconnect();
  }, []);

  return theme;
}

function cssColor(varName: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;

  const value = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return value || fallback;
}

function roadVisual(key: DisruptionStatus | "unmatched", theme: Theme): RoadVisual {
  const visual = ROAD_VISUAL_TOKENS[key];

  return {
    color: cssColor(visual.cssVar, visual.fallback[theme]),
    weight: visual.weight,
    opacity: visual.opacity,
  };
}

function getRoadVisuals(theme: Theme): RoadVisuals {
  return {
    overdue: roadVisual("overdue", theme),
    awaiting_closeout: roadVisual("awaiting_closeout", theme),
    neglected: roadVisual("neglected", theme),
    active: roadVisual("active", theme),
    completed: roadVisual("completed", theme),
    on_hold: roadVisual("on_hold", theme),
    unmatched: roadVisual("unmatched", theme),
  };
}

export default memo(MumbaiMap);
