import type { ReactNode } from "react";

interface StatCellItem {
  label: string;
  value: string;
  tone?: string;
}

interface StatsGridProps {
  cells: StatCellItem[];
  mobileColumns?: 1 | 2;
  valueSize?: "md" | "lg";
}

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function StatsGrid({ cells, mobileColumns = 2, valueSize = "md" }: StatsGridProps) {
  const mobileColumnsClass = mobileColumns === 1 ? "grid-cols-1" : "grid-cols-2";

  return (
    <section className={`grid ${mobileColumnsClass} border border-border bg-surface-elevated shadow-ledger sm:grid-cols-3`}>
      {cells.map((cell) => (
        <StatCell
          key={cell.label}
          label={cell.label}
          value={cell.value}
          tone={cell.tone}
          mobileColumns={mobileColumns}
          valueSize={valueSize}
        />
      ))}
    </section>
  );
}

export function StatCell({
  label,
  value,
  tone = "text-text-primary",
  mobileColumns = 2,
  valueSize = "md",
}: {
  label: string;
  value: ReactNode;
  tone?: string;
  mobileColumns?: 1 | 2;
  valueSize?: "md" | "lg";
}) {
  const mobileBorderClass = mobileColumns === 1 ? "border-r-0" : "even:border-r-0 last:border-r-0";
  const valueSizeClass = valueSize === "lg" ? "text-3xl" : "text-2xl";

  return (
    <div
      className={`border-b border-r border-border p-4 last:border-b-0 sm:border-b sm:border-r sm:[&:nth-child(3n)]:border-r-0 sm:[&:nth-last-child(-n+3)]:border-b-0 ${mobileBorderClass}`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">{label}</div>
      <div className={`mt-2 font-mono ${valueSizeClass} font-semibold ${tone}`}>{value}</div>
    </div>
  );
}

export function formatDate(date: string | null): string {
  if (!date) return "N/A";

  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return date;

  return dateFormatter.format(parsed);
}
