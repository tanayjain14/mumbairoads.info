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
import { wardNames } from "../wardNames";

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const CITY_VIEW: L.LatLngBoundsExpression = [[18.91, 72.77], [19.28, 72.99]];
const MUMBAI_BOUNDS: [[number, number], [number, number]] = [
  [18.8, 72.56],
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
  ward: string | null;
  onSelectWard: (ward: string | null) => void;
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
  ward,
  onSelectWard,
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
    const controlSpace = Math.min(96, map.getContainer().clientHeight / 4);
    map.fitBounds(bounds, {
      padding: [48, controlSpace],
      maxZoom: 16,
    });
  }, [map, segments, selectedProjectId]);

  function zoomToWard() {
    const bounds = L.latLngBounds([] as L.LatLngExpression[]);
    entriesRef.current.forEach(({ layer, project }, i) => {
      if (project?.ward === ward && !segments[i].outsideWard) bounds.extend(layer.getBounds());
    });
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [36, 70], maxZoom: 15 });
  }

  return (
    <>
      <WardShortcuts ward={ward} onSelectWard={onSelectWard} onZoom={zoomToWard} />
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

// Approximate label anchors only. Membership always comes from BMC’s project ward.
const SHORTCUTS = [
  ["T", 19.172, 72.953, 1, 0.22],
  ["S", 19.147, 72.937, 1, 0.35],
  ["N", 19.089, 72.907, 1, 0.48],
  ["M/W", 19.052, 72.896, 1, 0.61],
  ["G/N", 19.018, 72.842, 1, 0.74],
  ["A", 18.93, 72.832, 1, 0.86],
  ["R/C", 19.23, 72.853, -1, 0.13],
  ["P/N", 19.186, 72.843, -1, 0.27],
  ["K/W", 19.127, 72.83, -1, 0.41],
  ["H/W", 19.062, 72.83, -1, 0.55],
  ["D", 18.962, 72.816, -1, 0.78],
] as const;

function WardShortcuts({
  ward,
  onSelectWard,
  onZoom,
}: Pick<MumbaiMapProps, "ward" | "onSelectWard"> & { onZoom: () => void }) {
  const map = useMap();
  const ref = useLeafletInteractionContainment<HTMLDivElement>();
  const [overview, setOverview] = useState(true);
  const [pins, setPins] = useState<{ code: string; x: number; y: number; left: number; top: number }[]>([]);

  useEffect(() => {
    function position() {
      const { x: width, y: height } = map.getSize();
      const offset = Math.min(width / 2 - 47, height * 0.42);
      setOverview(map.getBounds().contains(CITY_VIEW));
      setPins(
        SHORTCUTS.flatMap(([code, lat, lng, side, fraction]) => {
          const { x, y } = map.latLngToContainerPoint([lat, lng]);
          if (x < 0 || y < 0 || x > width || y > height || (width < 600 && (code === "A" || code === "R/C"))) return [];
          return [{ code, x, y, left: width / 2 + side * offset, top: height * fraction }];
        }),
      );
    }
    position();
    map.on("moveend resize", position);
    return () => {
      map.off("moveend resize", position);
    };
  }, [map]);

  return (
    <div ref={ref} className="ward-shortcuts pointer-events-none absolute inset-0 z-[650]">
      {overview && (
        <>
          <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
            {pins.map(({ code, x, y, left, top }) => (
              <line key={code} x1={x} y1={y} x2={left} y2={top} stroke="currentColor" opacity="0.4" />
            ))}
          </svg>
          {pins.map(({ code, left, top }) => (
            <button
              key={code}
              className="ward-pin"
              style={{ left, top }}
              aria-label={`${wardNames[code]}, Ward ${code}`}
              aria-pressed={code === ward}
              onClick={() => onSelectWard(code === ward ? null : code)}
            >
              {wardNames[code].replace(" West", " W")}
            </button>
          ))}
        </>
      )}
      <div className={`absolute inset-x-0 flex justify-center gap-1 ${overview ? "top-11" : "top-[72px]"}`}>
        {ward && (
          <button className="ward-zoom" onClick={onZoom}>
            Zoom to Ward {ward}
          </button>
        )}
        {!overview && <button onClick={() => map.fitBounds(CITY_VIEW, { padding: [12, 36] })}>City view</button>}
      </div>
    </div>
  );
}

function roadDisplayVisual(
  project: DashboardProject | null,
  isSelected: boolean,
  currentTodayIST: string,
  roadVisuals: RoadVisuals,
  theme: Theme,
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
        bounds={CITY_VIEW}
        boundsOptions={{ padding: [12, 36] }}
        zoomSnap={0.25}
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
            aria-label="Disruption status legend"
            onClick={() => setLegendOpen((open) => !open)}
            className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-text-secondary"
          >
            <span>{legendOpen ? "Hide legend" : "Map legend"}</span>
            <span className="text-civic" aria-hidden="true">{legendOpen ? "−" : "+"}</span>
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
