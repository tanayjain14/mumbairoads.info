import { useMemo, useState } from "react";
import { daysOverdue, deriveDisruption } from "@/lib/data/derive";
import type { DashboardProject } from "@/lib/data/types";
import { getStatusDisplayText } from "./Map/statusLabels";
import { wardNames } from "./wardNames";

interface ProjectsProps {
  projects: DashboardProject[];
  today: string;
}

export function RoadList({
  projects,
  today,
  onSelect,
  showContractor = false,
}: ProjectsProps & { onSelect: (id: string) => void; showContractor?: boolean }) {
  const [limit, setLimit] = useState(8);
  const rows = useMemo(
    () =>
      projects
        .map((project) => ({
          project,
          status: deriveDisruption(project, today),
          late: daysOverdue(project, today),
        }))
        .sort((a, b) => b.late - a.late || a.project.roadName.localeCompare(b.project.roadName)),
    [projects, today],
  );

  if (!rows.length) return <p className="py-3 text-sm text-text-muted">No roads match these filters.</p>;
  return (
    <div className="mt-2 divide-y divide-border-muted">
      {rows.slice(0, limit).map(({ project, status, late }) => (
        <button
          key={project.id}
          onClick={() => onSelect(project.id)}
          className="group block w-full py-2.5 text-left text-xs leading-[18px]"
        >
          <span className="block text-[13px] font-medium group-hover:underline">{project.roadName} ›</span>
          <span className="text-text-muted">
            Ward {project.ward ?? "unknown"}
            {!project.hasGeometry && " · Unmapped"} ·{" "}
          </span>
          <span className={status === "overdue" ? "text-accent-red" : "text-text-secondary"}>
            {getStatusDisplayText(status, late)}
          </span>
          {showContractor && (
            <span className="block text-text-muted">{project.contractor || "Contractor unknown"}</span>
          )}
        </button>
      ))}
      {rows.length > limit && (
        <button className="btn mt-3 w-full text-xs" onClick={() => setLimit(limit + 20)}>
          Show more roads ({rows.length - limit} left)
        </button>
      )}
    </div>
  );
}

export function OverdueRanking({
  projects,
  today,
  onWard,
  onContractor,
}: ProjectsProps & {
  onWard: (ward: string) => void;
  onContractor: (name: string) => void;
}) {
  const [group, setGroup] = useState<"ward" | "contractor">("ward");
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const project of projects) {
      if (project.status !== "In Progress" || deriveDisruption(project, today) !== "overdue") continue;
      const key = project[group] ?? "";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [group, projects, today]);

  return (
    <section className="card report-card" aria-label="Most overdue projects">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="card-title">Most overdue projects</h2>
        <select
          className="field select-control"
          aria-label="Rank overdue projects"
          value={group}
          onChange={(event) => {
            setGroup(event.target.value as typeof group);
            setAll(false);
          }}
        >
          <option value="ward">By ward</option>
          <option value="contractor">By contractor</option>
        </select>
      </div>
      {!rows.length && <p className="mt-2 text-sm">No overdue projects.</p>}
      {(all ? rows : rows.slice(0, 4)).map(([key, count]) => (
        <button
          key={key}
          className="rank-row"
          disabled={!key}
          onClick={() => (group === "ward" ? onWard(key) : onContractor(key))}
        >
          <span>
            {!key ? `Unknown ${group}` : group === "ward" && wardNames[key] ? `${wardNames[key]} (${key})` : key}
          </span>
          <i style={{ width: `${(100 * count) / rows[0][1]}%`, "--count": count } as React.CSSProperties} />
          <b>{count}</b>
        </button>
      ))}
      {rows.length > 4 && (
        <button className="btn mt-2 w-full text-xs" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `See all ${rows.length} ${group}s with delays`}
        </button>
      )}
    </section>
  );
}
