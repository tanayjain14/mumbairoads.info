interface DisruptionStats {
  totalProjects: number;
  overdueCount: number;
  neglectedCount: number;
  activeCount: number;
  completedCount: number;
  disruptedKm: string;
  contractors: number;
}

interface StatsBarProps {
  stats: DisruptionStats;
}

export default function StatsBar({ stats }: StatsBarProps) {
  const statItems = [
    { label: "Road Projects", value: stats.totalProjects, color: "text-accent-cyan" },
    { label: "Overdue", value: stats.overdueCount, color: "text-accent-red", highlight: stats.overdueCount > 0 },
    { label: "Neglected", value: stats.neglectedCount, color: "text-accent-orange" },
    { label: "Active Work", value: stats.activeCount, color: "text-accent-green" },
    { label: "Disrupted", value: stats.disruptedKm, color: "text-accent-yellow" },
    { label: "Contractors", value: stats.contractors, color: "text-accent-blue" },
  ];

  return (
    <div className="bg-surface border-b border-border px-6 py-3">
      <div className="flex items-center justify-between gap-3">
        {statItems.map((item) => (
          <div
            key={item.label}
            className={`stat-card flex-1 bg-surface-elevated border rounded-lg px-3 py-3 text-center ${
              item.highlight ? 'border-accent-red/50 bg-accent-red/10' : 'border-border'
            }`}
          >
            <div className={`text-2xl font-bold ${item.color}`}>
              {item.value}
            </div>
            <div className="text-xs text-text-muted uppercase tracking-wider mt-1">
              {item.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
