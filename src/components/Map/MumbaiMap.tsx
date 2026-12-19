"use client";

import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { linkRoadSegments } from "@/lib/data/dashboard";
import { daysOverdue, deriveDisruption } from "@/lib/data/derive";
import type { DashboardProject, DisruptionStatus, RoadSegment, RoadsGeoJson } from "@/lib/data/types";
import { formatBmcDate } from "@/lib/format";
import type { PlaceTarget } from "@/lib/search/geocode";
import NearMeRoadsControl from "./NearMeRoadsControl";
import { isRoadFeatureVisible } from "./roadVisibility";
import { getStatusDisplayText, MAP_LEGEND_ITEMS } from "./statusLabels";
import { basemapFor } from "./basemap";
import { useLeafletInteractionContainment } from "./useLeafletInteractionContainment";
import { useRoadsGeoJson } from "./useRoadsGeoJson";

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

export interface MumbaiMapProps {
  roadsUrl: string;
  projectById: ReadonlyMap<string, DashboardProject>;
  visibleProjectIds: ReadonlySet<string>;
  hasActiveFilters: boolean;
  currentTodayIST: string;
  selectedProjectId: string | null;
  onProjectSelect: (projectId: string | null) => void;
  placeTarget?: PlaceTarget | null;
  onPlaceTargetDismiss?: () => void;
}

interface RoadsLayerProps extends Omit<MumbaiMapProps, "roadsUrl"> {
  roads: RoadsGeoJson;
  roadVisuals: RoadVisuals;
  theme: Theme;
}

interface RoadEntry {
  layer: L.Polyline;
  project: DashboardProject | null;
  applyVisual: (visual: RoadVisual) => void;
}

/** Leaflet only tracks window resizes; the map also grows when the dashboard's top bars collapse. */
function MapResizeSync() {
  const map = useMap();

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  return null;
}

function RoadsLayer({
  roads,
  projectById,
  visibleProjectIds,
  hasActiveFilters,
  currentTodayIST,
  selectedProjectId,
  onProjectSelect,
  placeTarget,
  onPlaceTargetDismiss,
  roadVisuals,
  theme,
}: RoadsLayerProps) {
  const map = useMap();
  const segments = useMemo(() => linkRoadSegments(roads, projectById), [roads, projectById]);
  const [group] = useState(() => L.layerGroup());
  const entriesRef = useRef<RoadEntry[]>([]);
  const [shownCount, setShownCount] = useState(0);
  const roadsLoadedControlRef = useLeafletInteractionContainment<HTMLDivElement>();
  const select = useEffectEvent(onProjectSelect);
  const tooltip = useEffectEvent((segment: RoadSegment) => roadTooltipHtml(segment, currentTodayIST, roadVisuals));

  // Bind once per snapshot. Leaflet calls the content factory only on hover or tap.
  useEffect(() => {
    group.addTo(map);
    entriesRef.current = segments.map((segment) => {
      const { project, coordinates } = segment;
      const lines = coordinates.map((line) => line.map(([lng, lat]): L.LatLngTuple => [lat, lng]));
      const layer = L.polyline(lines);
      let resting: RoadVisual;
      layer.bindTooltip(() => tooltip(segment), { sticky: true, opacity: 1, className: "road-tooltip" });
      layer.on("click", () => select(project?.id ?? null));
      layer.on("mouseover", () => {
        layer.setStyle({ weight: Math.max(resting.weight + 1.5, 4), opacity: 1 });
      });
      layer.on("mouseout", () => layer.setStyle(resting));
      return {
        layer,
        project,
        applyVisual(visual: RoadVisual) {
          // Reattached layers keep their style, unless removed mid-hover.
          if (resting === visual && layer.options.weight === visual.weight) return;
          resting = visual;
          layer.setStyle(visual);
        },
      };
    });

    return () => {
      group.clearLayers();
      group.remove();
      entriesRef.current = [];
    };
  }, [group, map, segments]);

  useEffect(() => {
    let shown = 0;
    const selectedLayers: L.Polyline[] = [];

    for (const entry of entriesRef.current) {
      const { layer, project } = entry;
      const attached = group.hasLayer(layer);
      const visible = isRoadFeatureVisible({
        projectId: project?.id ?? null,
        selectedProjectId,
        visibleProjectIds,
        hasActiveFilters,
      });

      if (!visible) {
        if (attached) group.removeLayer(layer);
        continue;
      }

      const selected = project?.id === selectedProjectId;
      entry.applyVisual(roadDisplayVisual(project, selected, currentTodayIST, roadVisuals, theme));
      if (!attached) group.addLayer(layer);
      if (selected) selectedLayers.push(layer);
      shown += 1;
    }

    for (const layer of selectedLayers) layer.bringToFront();
    setShownCount(shown);
  }, [segments, group, visibleProjectIds, hasActiveFilters, selectedProjectId, currentTodayIST, roadVisuals, theme]);

  useEffect(() => {
    if (!selectedProjectId) return;
    const bounds = L.latLngBounds([] as L.LatLngExpression[]);
    for (const { layer, project } of entriesRef.current) {
      if (project?.id === selectedProjectId) bounds.extend(layer.getBounds());
    }
    if (!bounds.isValid()) return;
    // Selection opens the detail panel over the map. Its desktop copy has zero width on phones.
    const panelWidth = document.getElementById("desktop-road-detail-panel")?.offsetWidth ?? 0;
    const controlSpace = Math.min(96, map.getContainer().clientHeight / 4);
    map.fitBounds(bounds, {
      paddingTopLeft: [48, controlSpace],
      paddingBottomRight: [48 + panelWidth, controlSpace],
      maxZoom: 16,
    });
  }, [map, segments, selectedProjectId]);

  return (
    <>
      <NearMeRoadsControl
        segments={segments}
        currentTodayIST={currentTodayIST}
        onProjectSelect={onProjectSelect}
        placeTarget={placeTarget}
        onPlaceTargetDismiss={onPlaceTargetDismiss}
      />
      <div ref={roadsLoadedControlRef} className="roads-loaded-control leaflet-bottom leaflet-right mb-8 mr-3">
        <div className="leaflet-control map-control-card px-3 py-2 font-mono text-xs text-text-muted">
          {shownCount.toLocaleString("en-IN")} road segments shown
        </div>
      </div>
    </>
  );
}

function roadDisplayVisual(
  project: DashboardProject | null,
  isSelected: boolean,
  currentTodayIST: string,
  roadVisuals: RoadVisuals,
  theme: Theme
): RoadVisual {
  const visual = project ? roadVisuals[deriveDisruption(project, currentTodayIST)] : roadVisuals.unmatched;
  if (!isSelected) return visual;

  return { color: SELECTED_ROAD_HIGHLIGHT[theme], weight: Math.max(visual.weight + 3, 7), opacity: 1 };
}

function roadTooltipHtml({ project, outsideWard }: RoadSegment, currentTodayIST: string, roadVisuals: RoadVisuals): string {
  const disruption = project ? deriveDisruption(project, currentTodayIST) : null;
  const overdueDays = project ? daysOverdue(project, currentTodayIST) : 0;
  const statusText = getStatusDisplayText(disruption, overdueDays);
  const statusColor = disruption ? roadVisuals[disruption].color : roadVisuals.unmatched.color;
  const endDateStr = project?.endDate ? formatBmcDate(project.endDate).label : "";
  const safeName = escapeHtml(project?.roadName ?? "Unmatched road segment");
  const safeWard = escapeHtml(project?.ward ?? "N/A");
  const safeContractor = escapeHtml(project?.contractorRaw || project?.contractor || "Contractor unknown");
  const lengthKm = project?.lengthM ? project.lengthM / 1000 : null;

  return `
    <div class="road-tooltip-body">
      <strong class="road-tooltip-title">${safeName}</strong>
      <div class="road-tooltip-meta">${outsideWard ? "BMC lists " : ""}Ward ${safeWard}${lengthKm ? `, ${lengthKm.toFixed(2)} km` : ""}</div>
      ${outsideWard ? `<div class="text-accent-orange">This line falls outside the listed ward on an older map. The work site is uncertain.</div>`
        : project?.geometryWarning ? `<div class="road-tooltip-meta">Mapped stretch uncertain</div>` : ""}
      <div class="road-tooltip-rule">
        <span style="color: ${statusColor}; font-weight: 700;">${statusText}</span>
      </div>
      ${project ? `<div class="road-tooltip-meta">BMC deadline: ${endDateStr || "unknown"}</div>` : ""}
      <div class="road-tooltip-contractor">${safeContractor}</div>
    </div>
  `;
}

function MumbaiMap({ roadsUrl, ...layerProps }: MumbaiMapProps) {
  const [legendOpen, setLegendOpen] = useState(false);
  const theme = useHtmlTheme();
  const roadVisuals = useMemo(() => getRoadVisuals(theme), [theme]);
  const basemap = basemapFor(theme);
  const [roadsState, retryRoads] = useRoadsGeoJson(roadsUrl);
  const legendRef = useLeafletInteractionContainment<HTMLDivElement>();

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={MUMBAI_CENTER}
        zoom={11}
        maxBounds={MUMBAI_BOUNDS}
        preferCanvas
        style={{ height: "100%", width: "100%", background: "var(--map-background)" }}
      >
        <TileLayer key={theme} url={basemap.url} attribution={basemap.attribution} className={basemap.className} />
        <MapResizeSync />
        {roadsState.status === "ready" && (
          <RoadsLayer {...layerProps} roads={roadsState.roads} roadVisuals={roadVisuals} theme={theme} />
        )}
      </MapContainer>

      {/* Starts below the dashboard's top-bars toggle, which hangs from the map's top edge. */}
      <div className="pointer-events-none absolute inset-x-3 top-11 z-map flex flex-col items-center gap-2">
        {layerProps.hasActiveFilters && (
          <div className="border border-border bg-surface px-3 py-1.5 shadow-ledger">
            <span className="text-xs font-semibold text-civic">Filtered view</span>
          </div>
        )}
        {roadsState.status === "loading" && (
          <div role="status" className="border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary shadow-ledger">
            Loading road geometry…
          </div>
        )}
        {roadsState.status === "error" && (
          <div role="alert" className="pointer-events-auto flex max-w-full items-center gap-3 border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary shadow-ledger">
            <span>Road geometry could not be loaded. Lists and statistics are unaffected.</span>
            <button
              type="button"
              onClick={retryRoads}
              className="pressable min-h-11 shrink-0 border border-border bg-surface-elevated px-3 text-xs font-bold text-text-primary"
            >
              Try again
            </button>
          </div>
        )}
      </div>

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

function readThemeFromDom(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

function useHtmlTheme(): Theme {
  const [theme, setTheme] = useState<Theme>(readThemeFromDom);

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

function getRoadVisuals(theme: Theme): RoadVisuals {
  const visuals = {} as RoadVisuals;
  for (const key of Object.keys(ROAD_VISUAL_TOKENS) as (keyof RoadVisuals)[]) {
    const token = ROAD_VISUAL_TOKENS[key];
    visuals[key] = { color: cssColor(token.cssVar, token.fallback[theme]), weight: token.weight, opacity: token.opacity };
  }
  return visuals;
}

export default memo(MumbaiMap);
