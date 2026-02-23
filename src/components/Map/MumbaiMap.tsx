"use client";

import { useEffect, useState, memo } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import type { GeoJsonObject, Feature, Geometry } from "geojson";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { FilterState } from "@/lib/types";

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
  onRoadSelect: (roadId: number | null) => void;
  filters?: FilterState;
}

interface RoadProperties {
  id: number;
  name: string;
  ward: string | null;
  zone: string | null;
  length_km: number | null;
  contractor_name: string | null;
  pothole_count: number;
  active_potholes: number;
  // Disruption data (from road projects)
  has_project?: boolean;
  project_status?: string | null;
  disruption_status?: 'overdue' | 'neglected' | 'active' | 'completed' | 'on_hold' | null;
  days_overdue?: number;
  start_date?: string | null;
  end_date?: string | null;
}

function buildGeoJsonUrl(filters?: FilterState): string {
  const params = new URLSearchParams();
  if (filters?.ward) params.set("ward", filters.ward);
  if (filters?.contractor) params.set("contractor", filters.contractor);
  if (filters?.disruptions && filters.disruptions.length > 0) params.set("disruption", filters.disruptions.join(","));
  if (filters?.search) params.set("search", filters.search);
  const qs = params.toString();
  return `/api/projects/geojson${qs ? `?${qs}` : ""}`;
}

// Component to handle road data loading
function RoadsLayer({ onRoadSelect, filters }: { onRoadSelect: (id: number | null) => void; filters?: FilterState }) {
  const map = useMap();
  const [roadsData, setRoadsData] = useState<GeoJsonObject | null>(null);
  const [roadCount, setRoadCount] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const url = buildGeoJsonUrl(filters);

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setRoadsData(data);
        setRoadCount(data.features?.length || 0);
        setDataVersion((v) => v + 1);
      })
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });

    return () => controller.abort();
  }, [filters?.ward, filters?.contractor, JSON.stringify(filters?.disruptions), filters?.search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Disruption Intensity color logic
  const getDisruptionColor = (props: RoadProperties) => {
    if (!props.has_project || !props.disruption_status) {
      if (props.active_potholes > 5) return "#f97316"; // Orange
      return "#4b5563"; // Gray - no active work
    }

    switch (props.disruption_status) {
      case 'overdue':
        return "#ef4444"; // Red - Critical
      case 'neglected':
        return "#f97316"; // Orange - Warning
      case 'active':
        return "#22c55e"; // Green - Active work on schedule
      case 'completed':
        return "#06b6d4"; // Cyan - Recently completed
      case 'on_hold':
        return "#eab308"; // Yellow - On hold
      default:
        return "#4b5563"; // Gray
    }
  };

  const style = (feature: Feature<Geometry, RoadProperties> | undefined) => ({
    color: getDisruptionColor(feature?.properties ?? ({} as RoadProperties)),
    weight: feature?.properties?.has_project ? 4 : 2,
    opacity: feature?.properties?.has_project ? 0.9 : 0.5,
  });

  const onEachFeature = (feature: Feature<Geometry, RoadProperties>, layer: L.Layer) => {
    const props = feature.properties;

    const getStatusDisplay = () => {
      if (!props.has_project || !props.disruption_status) {
        return { text: 'No active project', color: '#666' };
      }
      switch (props.disruption_status) {
        case 'overdue':
          return { text: `🔴 OVERDUE by ${props.days_overdue} days`, color: '#ef4444' };
        case 'neglected':
          return { text: '🟠 NOT STARTED (Approved)', color: '#f97316' };
        case 'active':
          return { text: '🟢 Active work', color: '#22c55e' };
        case 'completed':
          return { text: '✅ Recently completed', color: '#06b6d4' };
        case 'on_hold':
          return { text: '⏸️ On Hold', color: '#eab308' };
        default:
          return { text: props.project_status || 'Unknown', color: '#666' };
      }
    };

    const status = getStatusDisplay();
    const endDateStr = props.end_date
      ? new Date(props.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : '';

    // Escape user-provided data to prevent XSS
    const safeName = escapeHtml(props.name || "Unknown Road");
    const safeWard = escapeHtml(props.ward || "N/A");
    const safeContractor = escapeHtml(props.contractor_name || "No contractor assigned");

    layer.bindTooltip(`
      <div style="font-family: monospace; font-size: 12px; max-width: 280px;">
        <strong>${safeName}</strong><br/>
        <span style="color: #888;">Ward ${safeWard}</span>
        ${props.length_km ? ` · ${props.length_km.toFixed(2)} km` : ""}<br/>
        <div style="margin: 4px 0; padding: 4px 0; border-top: 1px solid #333;">
          <span style="color: ${status.color}; font-weight: bold;">${status.text}</span>
        </div>
        ${props.end_date ? `<span style="color: #888;">Expected: ${endDateStr}</span><br/>` : ''}
        <span style="color: #06b6d4; font-size: 11px;">${safeContractor}</span>
      </div>
    `, { sticky: true });

    layer.on("click", () => {
      onRoadSelect(props.id);
    });

    layer.on("mouseover", (e) => {
      (e.target as L.Path).setStyle({ weight: 5, opacity: 1 });
    });
    layer.on("mouseout", (e) => {
      (e.target as L.Path).setStyle({
        weight: props.has_project ? 4 : 2,
        opacity: props.has_project ? 0.9 : 0.5,
      });
    });
  };

  if (!roadsData) {
    return null;
  }

  return (
    <>
      <GeoJSON key={dataVersion} data={roadsData} style={style} onEachFeature={onEachFeature} />
      {/* Road count indicator */}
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
          {roadCount.toLocaleString()} roads loaded
        </div>
      </div>
    </>
  );
}

function MumbaiMap({ onRoadSelect, filters }: MumbaiMapProps) {
  const [mounted, setMounted] = useState(false);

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
        style={{ height: "100%", width: "100%", background: "#0a0a0a" }}
      >
        {/* Dark tile layer - CartoDB Dark Matter */}
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
        />
        <RoadsLayer onRoadSelect={onRoadSelect} filters={filters} />
      </MapContainer>

      {/* Active filter indicator */}
      {filters && (filters.ward || filters.contractor || filters.disruptions.length > 0 || filters.search) && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-accent-cyan/20 border border-accent-cyan/50 rounded-lg px-3 py-1.5 z-[1000]">
          <span className="text-xs text-accent-cyan font-medium">Filtered view</span>
        </div>
      )}

      {/* Map Legend - Disruption Intensity */}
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
            <div className="w-4 h-1 rounded" style={{ backgroundColor: '#4b5563' }} />
            <span className="text-xs text-text-secondary">No Active Project</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(MumbaiMap);
