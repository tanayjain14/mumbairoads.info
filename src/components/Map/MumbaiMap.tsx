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

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const MUMBAI_CENTER: [number, number] = [19.076, 72.8777]; // Leaflet uses [lat, lng]
const MUMBAI_BOUNDS: [[number, number], [number, number]] = [
  [18.89, 72.75],
  [19.27, 72.99],
];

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

  const getDisruptionColor = (project: Project | null) => {
    if (!project) return "#4b5563";

    switch (deriveDisruption(project, currentTodayIST)) {
      case "overdue":
        return "#ef4444";
      case "neglected":
        return "#f97316";
      case "active":
        return "#22c55e";
      case "completed":
        return "#06b6d4";
      case "on_hold":
        return "#eab308";
    }
  };

  const style = (feature: Feature<Geometry, RoadFeatureProps> | undefined) => {
    const project = feature?.properties ? getProject(feature.properties) : null;

    return {
      color: getDisruptionColor(project),
      weight: project ? 4 : 2,
      opacity: project ? 0.9 : 0.5,
    };
  };

  const onEachFeature = (feature: Feature<Geometry, RoadFeatureProps>, layer: L.Layer) => {
    const project = getProject(feature.properties);
    const disruption = project ? deriveDisruption(project, currentTodayIST) : null;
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
      <div style="font-family: monospace; font-size: 12px; max-width: 280px;">
        <strong>${safeName}</strong><br/>
        <span style="color: #888;">Ward ${safeWard}</span>
        ${lengthKm ? ` · ${lengthKm.toFixed(2)} km` : ""}<br/>
        <div style="margin: 4px 0; padding: 4px 0; border-top: 1px solid #333;">
          <span style="color: ${status.color}; font-weight: bold;">${status.text}</span>
        </div>
        ${project?.endDate ? `<span style="color: #888;">Expected: ${endDateStr}</span><br/>` : ""}
        <span style="color: #06b6d4; font-size: 11px;">${safeContractor}</span>
      </div>
    `, { sticky: true });

    layer.on("click", () => {
      onProjectSelect(project?.id ?? null);
    });

    layer.on("mouseover", (e) => {
      (e.target as L.Path).setStyle({ weight: 5, opacity: 1 });
    });
    layer.on("mouseout", (e) => {
      (e.target as L.Path).setStyle({
        weight: project ? 4 : 2,
        opacity: project ? 0.9 : 0.5,
      });
    });
  };

  if (error) {
    return (
      <div className="leaflet-top leaflet-left" style={{ marginTop: "80px", marginLeft: "10px" }}>
        <div className="leaflet-control" style={{
          background: "#1a1a1a",
          border: "1px solid #ef4444",
          borderRadius: "8px",
          padding: "8px 12px",
          color: "#ef4444",
          fontSize: "12px",
          fontFamily: "monospace",
        }}>
          {error}
        </div>
      </div>
    );
  }

  if (!filteredRoadsData) {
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
      <div className="leaflet-bottom leaflet-left" style={{ marginBottom: "120px", marginLeft: "10px" }}>
        <div className="leaflet-control" style={{
          background: "#1a1a1a",
          border: "1px solid #262626",
          borderRadius: "8px",
          padding: "8px 12px",
          color: "#666",
          fontSize: "12px",
          fontFamily: "monospace",
        }}>
          {filteredRoadsData.features.length.toLocaleString()} roads loaded
        </div>
      </div>
    </>
  );
}

function MumbaiMap(props: MumbaiMapProps) {
  const [mounted, setMounted] = useState(false);
  const { filters } = props;

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-accent-cyan border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-text-muted text-sm mt-2">Loading map...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <MapContainer
        center={MUMBAI_CENTER}
        zoom={11}
        maxBounds={MUMBAI_BOUNDS}
        preferCanvas
        style={{ height: "100%", width: "100%", background: "#0a0a0a" }}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
        />
        <RoadsLayer {...props} />
      </MapContainer>

      {(filters.ward || filters.contractor || filters.disruptions.length > 0 || filters.search) && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-accent-cyan/20 border border-accent-cyan/50 rounded-lg px-3 py-1.5 z-[1000]">
          <span className="text-xs text-accent-cyan font-medium">Filtered view</span>
        </div>
      )}

      <div className="absolute bottom-4 left-4 bg-surface-elevated border border-border rounded-lg p-4 z-[1000]">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">
          Disruption Status
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-accent-red rounded" />
            <span className="text-xs text-text-secondary">Overdue (Critical)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-accent-orange rounded" />
            <span className="text-xs text-text-secondary">Not Started (Neglected)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-accent-green rounded" />
            <span className="text-xs text-text-secondary">Active Work (On Schedule)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-accent-cyan rounded" />
            <span className="text-xs text-text-secondary">Recently Completed</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-accent-yellow rounded" />
            <span className="text-xs text-text-secondary">On Hold</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 rounded" style={{ backgroundColor: "#4b5563" }} />
            <span className="text-xs text-text-secondary">No Active Project</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function getStatusDisplay(disruption: DisruptionStatus | null, overdueDays: number) {
  switch (disruption) {
    case "overdue":
      return { text: `OVERDUE by ${overdueDays} days`, color: "#ef4444" };
    case "neglected":
      return { text: "NOT STARTED (Approved)", color: "#f97316" };
    case "active":
      return { text: "Active work", color: "#22c55e" };
    case "completed":
      return { text: "Recently completed", color: "#06b6d4" };
    case "on_hold":
      return { text: "On Hold", color: "#eab308" };
    default:
      return { text: "No active project", color: "#666" };
  }
}

export default memo(MumbaiMap);
