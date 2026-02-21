"use client";

import { useEffect, useState } from "react";

interface RoadDetail {
  id: number;
  name: string;
  ward: string | null;
  zone: string | null;
  road_type: string | null;
  length_km: number | null;
  contractor: {
    id: number;
    name: string;
    total_roads_assigned: number;
    avg_resolution_days: number | null;
  } | null;
  stats: {
    active_potholes: number;
    resolved_potholes: number;
    total_potholes: number;
    total_spent: number;
  };
  repairs: {
    id: number;
    repair_type: string | null;
    cost_rupees: number | null;
    completed_at: string | null;
    contractor: { name: string } | null;
  }[];
}

interface ProjectMatch {
  id: number;
  road_name: string;
  contractor_name: string;
  ward: string | null;
  status: string;
  disruption_status: string;
  days_overdue: number;
  start_date: string | null;
  end_date: string | null;
  length_m: number | null;
}

interface LinkedTender {
  id: number;
  tender_title: string | null;
  filename: string;
  estimated_cost_rupees: number | null;
  summary: { executive_summary: string | null } | null;
}

interface RoadDetailPanelProps {
  roadId: number;
  onClose: () => void;
}

function formatCurrency(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)} K`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

function getDisruptionBadge(status: string) {
  switch (status) {
    case "overdue":
      return { label: "OVERDUE", cls: "bg-accent-red/20 text-accent-red border-accent-red/50" };
    case "neglected":
      return { label: "NOT STARTED", cls: "bg-accent-orange/20 text-accent-orange border-accent-orange/50" };
    case "active":
      return { label: "ACTIVE", cls: "bg-accent-green/20 text-accent-green border-accent-green/50" };
    case "completed":
      return { label: "COMPLETED", cls: "bg-accent-cyan/20 text-accent-cyan border-accent-cyan/50" };
    case "on_hold":
      return { label: "ON HOLD", cls: "bg-accent-yellow/20 text-accent-yellow border-accent-yellow/50" };
    default:
      return { label: status, cls: "bg-surface-elevated text-text-muted border-border" };
  }
}

export default function RoadDetailPanel({ roadId, onClose }: RoadDetailPanelProps) {
  const [road, setRoad] = useState<RoadDetail | null>(null);
  const [projects, setProjects] = useState<ProjectMatch[]>([]);
  const [tenders, setTenders] = useState<LinkedTender[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAllRepairs, setShowAllRepairs] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setProjects([]);
    setTenders([]);
    setShowAllRepairs(false);

    fetch(`/api/roads/${roadId}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Road not found");
        return res.json();
      })
      .then((data) => {
        setRoad(data);
        setLoading(false);

        // Secondary fetch: find matching projects by road name
        if (data.name) {
          fetch(`/api/projects?search=${encodeURIComponent(data.name)}`, { signal: controller.signal })
            .then((r) => r.ok ? r.json() : [])
            .then((pData) => { if (Array.isArray(pData)) setProjects(pData); })
            .catch(() => {});
        }

        // Tertiary fetch: find linked tenders for the contractor
        if (data.contractor?.name) {
          fetch(`/api/contractors/tenders?name=${encodeURIComponent(data.contractor.name)}`, { signal: controller.signal })
            .then((r) => r.ok ? r.json() : [])
            .then((tData) => { if (Array.isArray(tData)) setTenders(tData); })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err.message);
        setLoading(false);
      });

    return () => controller.abort();
  }, [roadId]);

  if (loading) {
    return (
      <div className="w-96 bg-surface border-l border-border p-6 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-accent-cyan border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !road) {
    return (
      <div className="w-96 bg-surface border-l border-border p-6">
        <div className="text-text-muted">{error || "Road data not found"}</div>
        <button onClick={onClose} className="mt-4 text-accent-cyan text-sm">
          Close
        </button>
      </div>
    );
  }

  const getRatingColor = (rating: number | null) => {
    if (rating === null) return "text-text-muted";
    if (rating >= 4) return "text-accent-green";
    if (rating >= 3) return "text-accent-yellow";
    if (rating >= 2) return "text-accent-orange";
    return "text-accent-red";
  };

  const contractorRating = road.contractor?.avg_resolution_days
    ? Math.max(1, Math.min(5, 5 - road.contractor.avg_resolution_days / 5))
    : null;

  const visibleRepairs = showAllRepairs ? road.repairs : road.repairs.slice(0, 5);

  return (
    <div className="w-96 bg-surface border-l border-border flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border flex items-start justify-between">
        <div>
          <h2 className="font-semibold text-lg leading-tight">{road.name}</h2>
          <div className="text-text-muted text-sm mt-1">
            {road.length_km ? `${road.length_km.toFixed(2)} km` : ""}{" "}
            {road.ward && `· Ward ${road.ward}`}
          </div>
          {road.zone && (
            <div className="text-text-muted text-xs mt-1">{road.zone}</div>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Close road details"
          className="text-text-muted hover:text-text-primary transition-colors p-1"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Disruption Status (from matched projects) */}
        {projects.length > 0 && (
          <div>
            <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
              Project Status
            </h3>
            <div className="space-y-2">
              {projects.slice(0, 3).map((project) => {
                const badge = getDisruptionBadge(project.disruption_status);
                return (
                  <div key={project.id} className="bg-surface-elevated border border-border rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {project.days_overdue > 0 && (
                        <span className="text-xs text-accent-red font-semibold">
                          {project.days_overdue}d overdue
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-text-secondary">{project.contractor_name}</div>
                    <div className="flex gap-3 mt-1 text-xs text-text-muted">
                      {project.start_date && (
                        <span>Start: {new Date(project.start_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" })}</span>
                      )}
                      {project.end_date && (
                        <span>End: {new Date(project.end_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" })}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pothole Stats */}
        <div>
          <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
            Pothole Status
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-surface-elevated border border-border rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-accent-red">{road.stats.active_potholes}</div>
              <div className="text-xs text-text-muted">Active</div>
            </div>
            <div className="bg-surface-elevated border border-border rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-accent-green">{road.stats.resolved_potholes}</div>
              <div className="text-xs text-text-muted">Resolved</div>
            </div>
            <div className="bg-surface-elevated border border-border rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-text-secondary">{road.stats.total_potholes}</div>
              <div className="text-xs text-text-muted">Total</div>
            </div>
          </div>
        </div>

        {/* Current Contractor */}
        {road.contractor && (
          <div>
            <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
              Current Contractor
            </h3>
            <div className="bg-surface-elevated border border-border rounded-lg p-4">
              <div className="font-medium">{road.contractor.name}</div>
              <div className="flex items-center justify-between mt-2 text-sm">
                <span className="text-text-muted">Performance</span>
                <span className={`font-semibold ${getRatingColor(contractorRating)}`}>
                  {contractorRating ? `${contractorRating.toFixed(1)} / 5.0` : "N/A"}
                </span>
              </div>
              <div className="flex items-center justify-between mt-1 text-sm">
                <span className="text-text-muted">Roads Assigned</span>
                <span className="text-text-secondary">{road.contractor.total_roads_assigned}</span>
              </div>
              {road.contractor.avg_resolution_days !== null && (
                <div className="flex items-center justify-between mt-1 text-sm">
                  <span className="text-text-muted">Avg Resolution</span>
                  <span className="text-text-secondary">{road.contractor.avg_resolution_days.toFixed(1)} days</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Linked Tenders */}
        {tenders.length > 0 && (
          <div>
            <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
              Linked Tenders
            </h3>
            <div className="space-y-2">
              {tenders.slice(0, 3).map((tender) => (
                <div key={tender.id} className="bg-surface-elevated border border-border rounded-lg p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium leading-tight truncate">
                      {tender.tender_title || tender.filename}
                    </div>
                    {tender.estimated_cost_rupees !== null && (
                      <span className="text-xs font-bold text-accent-green flex-shrink-0">
                        {formatCurrency(tender.estimated_cost_rupees)}
                      </span>
                    )}
                  </div>
                  {tender.summary?.executive_summary && (
                    <div className="text-xs text-text-muted mt-1 line-clamp-2">
                      {tender.summary.executive_summary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Money Spent */}
        <div>
          <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
            Total Spent
          </h3>
          <div className="bg-surface-elevated border border-border rounded-lg p-4">
            <div className="text-2xl font-bold text-accent-cyan">
              {formatCurrency(road.stats.total_spent)}
            </div>
            <div className="text-xs text-text-muted mt-1">On repairs</div>
          </div>
        </div>

        {/* Repair Timeline */}
        {road.repairs.length > 0 && (
          <div>
            <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
              Repair History ({road.repairs.length})
            </h3>
            <div className="space-y-3">
              {visibleRepairs.map((repair, index) => (
                <div
                  key={repair.id}
                  className="bg-surface-elevated border border-border rounded-lg p-3 relative"
                >
                  {index < visibleRepairs.length - 1 && (
                    <div className="absolute left-6 top-full w-px h-3 bg-border" />
                  )}
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-medium text-sm">{repair.repair_type || "Repair"}</div>
                      <div className="text-xs text-text-muted mt-1">
                        {repair.contractor?.name || "Unknown contractor"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-accent-green">
                        {repair.cost_rupees ? formatCurrency(repair.cost_rupees) : "N/A"}
                      </div>
                      <div className="text-xs text-text-muted">
                        {repair.completed_at ? new Date(repair.completed_at).toLocaleDateString() : ""}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {road.repairs.length > 5 && (
              <button
                onClick={() => setShowAllRepairs((prev) => !prev)}
                className="w-full mt-2 py-1.5 text-xs text-text-muted hover:text-accent-cyan border border-border rounded-lg hover:border-accent-cyan/50 transition-colors"
              >
                {showAllRepairs ? "Show Less" : `Show All ${road.repairs.length} Repairs`}
              </button>
            )}
          </div>
        )}

        {/* Road Type */}
        {road.road_type && (
          <div>
            <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">
              Road Type
            </h3>
            <div className="bg-surface-elevated border border-border rounded-lg p-3">
              <span className="text-sm capitalize">{road.road_type}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
