"use client";

import { useEffect, useMemo, useState, memo } from "react";
import { MapContainer, TileLayer, GeoJSON } from "react-leaflet";
import type { Feature, Geometry, GeoJsonObject } from "geojson";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { daysOverdue, deriveDisruption } from "@/lib/data/derive";
import { applyFilters } from "@/lib/data/filter";
import { loadRoadsGeoJson } from "@/lib/data/load";
import type { DisruptionStatus, FilterState, Project, RoadFeatureProps, RoadsGeoJson } from "@/lib/data/types";
import NearMeRoadsControl from "./NearMeRoadsControl";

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

const ROAD_VISUALS: Record<DisruptionStatus | "unmatched", { color: string; weight: number; opacity: number }> = {
  overdue: { color: "#d2261f", weight: 6, opacity: 1 },
  neglected: { color: "#c25716", weight: 5.5, opacity: 0.98 },
  active: { color: "#157a3f", weight: 4, opacity: 0.72 },
  completed: { color: "#8aa6a0", weight: 2.5, opacity: 0.46 },
  on_hold: { color: "#8a6700", weight: 4, opacity: 0.72 },
  unmatched: { color: "#9b9388", weight: 1.5, opacity: 0.32 },
};

interface MumbaiMapProps {
  onProjectSelect: (projectId: string | null) => void;
  filters: FilterState;
  projects: Project[];
  projectById: Map<string, Project>;
  currentTodayIST: string;
}

function RoadsLayer({
  onProjectSelect,
  filters,
  projects,
  projectById,
  currentTodayIST,
}: MumbaiMapProps) {
  const [roadsData, setRoadsData] = useState<RoadsGeoJson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    loadRoadsGeoJson({ signal: controller.signal })
      .then((data) => {
        setRoadsData(data);
        setError(null);
        setDataVersion((version) => version + 1);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load road geometry");
      });

    return () => controller.abort();
  }, []);

  const visibleProjectIds = useMemo(() => {
    return new Set(applyFilters(projects, filters, currentTodayIST).map((project) => project.id));
  }, [projects, filters, currentTodayIST]);

  const hasActiveFilters = filters.search !== "" || filters.disruptions.length > 0 || filters.ward !== null || filters.contractor !== null;

  const filteredRoadsData = useMemo(() => {
    if (!roadsData) return null;

    return {
      ...roadsData,
      features: roadsData.features.filter((feature) => {
        const projectId = feature.properties.projectId;
        if (projectId) return visibleProjectIds.has(projectId);
        return !hasActiveFilters;
      }),
    };
  }, [roadsData, visibleProjectIds, hasActiveFilters]);

  const filterKey = useMemo(
    () =>
      [
        dataVersion,
        currentTodayIST,
        filters.search,
        filters.ward ?? "",
        filters.contractor ?? "",
        filters.disruptions.join("|"),
      ].join(":"),
    [dataVersion, currentTodayIST, filters]
  );

  const getProject = (props: RoadFeatureProps): Project | null => {
    if (!props.projectId) return null;
    return projectById.get(props.projectId) ?? null;
  };

  const getRoadVisual = (project: Project | null) => {
    if (!project) return ROAD_VISUALS.unmatched;
    return ROAD_VISUALS[deriveDisruption(project, currentTodayIST)];
  };

  const style = (feature: Feature<Geometry, RoadFeatureProps> | undefined) => {
    const project = feature?.properties ? getProject(feature.properties) : null;
    const visual = getRoadVisual(project);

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
    const visual = getRoadVisual(project);
    const overdueDays = project ? daysOverdue(project, currentTodayIST) : 0;
    const status = getStatusDisplay(disruption, overdueDays);
    const endDateStr = project?.endDate
      ? new Date(project.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
      : "";

    const safeName = escapeHtml(project?.roadName ?? "Unmatched road segment");
    const safeWard = escapeHtml(project?.ward ?? "N/A");
    const safeContractor = escapeHtml(project?.contractorRaw || project?.contractor || "No contractor assigned");
    const lengthKm = project?.lengthM ? project.lengthM / 1000 : null;

    layer.bindTooltip(`
      <div class="road-tooltip-body">
        <strong class="road-tooltip-title">${safeName}</strong>
        <div class="road-tooltip-meta">Ward ${safeWard}${lengthKm ? `, ${lengthKm.toFixed(2)} km` : ""}</div>
        <div class="road-tooltip-rule">
          <span style="color: ${status.color}; font-weight: 700;">${status.text}</span>
        </div>
        ${project?.endDate ? `<div class="road-tooltip-meta">Expected: ${endDateStr}</div>` : ""}
        <div class="road-tooltip-contractor">${safeContractor}</div>
      </div>
    `, { sticky: true, className: "road-tooltip" });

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

  if (error) {
    return (
      <div className="leaflet-top leaflet-left mt-20 ml-3">
        <div className="leaflet-control map-control-card px-3 py-2 text-xs font-semibold text-accent-red">
          {error}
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
      />
      <div className="leaflet-bottom leaflet-right mb-8 mr-3">
        <div className="leaflet-control map-control-card px-3 py-2 font-mono text-xs text-text-muted">
          {filteredRoadsData.features.length.toLocaleString()} roads loaded
        </div>
      </div>
    </>
  );
}

function MumbaiMap(props: MumbaiMapProps) {
  const [mounted, setMounted] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const { filters } = props;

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
        style={{ height: "100%", width: "100%", background: "#f1eadc" }}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
        />
        <RoadsLayer {...props} />
      </MapContainer>

      {(filters.ward || filters.contractor || filters.disruptions.length > 0 || filters.search) && (
        <div className="absolute left-1/2 top-3 z-map -translate-x-1/2 border border-border bg-surface px-3 py-1.5 shadow-ledger">
          <span className="text-xs font-semibold text-civic">Filtered view</span>
        </div>
      )}

      <div className="absolute bottom-3 left-3 z-map max-w-[calc(100%-1.5rem)]">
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
              <LegendRow visual={ROAD_VISUALS.overdue} label="Overdue (Critical)" />
              <LegendRow visual={ROAD_VISUALS.neglected} label="Not Started (Neglected)" />
              <LegendRow visual={ROAD_VISUALS.active} label="Active Work (On Schedule)" />
              <LegendRow visual={ROAD_VISUALS.completed} label="Recently Completed" />
              <LegendRow visual={ROAD_VISUALS.on_hold} label="On Hold" />
              <LegendRow visual={ROAD_VISUALS.unmatched} label="No Active Project" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LegendRow({ visual, label }: { visual: { color: string; weight: number; opacity: number }; label: string }) {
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

function getStatusDisplay(disruption: DisruptionStatus | null, overdueDays: number) {
  switch (disruption) {
    case "overdue":
      return { text: `OVERDUE by ${overdueDays} days`, color: ROAD_VISUALS.overdue.color };
    case "neglected":
      return { text: "NOT STARTED (Approved)", color: ROAD_VISUALS.neglected.color };
    case "active":
      return { text: "Active work", color: ROAD_VISUALS.active.color };
    case "completed":
      return { text: "Recently completed", color: ROAD_VISUALS.completed.color };
    case "on_hold":
      return { text: "On Hold", color: ROAD_VISUALS.on_hold.color };
    default:
      return { text: "No active project", color: ROAD_VISUALS.unmatched.color };
  }
}

export default memo(MumbaiMap);
