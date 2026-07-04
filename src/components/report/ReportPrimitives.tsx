import type { ReactNode } from "react";
import { formatBmcDate } from "@/lib/format";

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

const DESKTOP_COLUMNS = 3;

export function StatsGrid({ cells, mobileColumns = 2, valueSize = "md" }: StatsGridProps) {
  const mobileColumnsClass = mobileColumns === 1 ? "grid-cols-1" : "grid-cols-2";

  return (
    <section className={`grid ${mobileColumnsClass} border border-border bg-surface-elevated shadow-ledger sm:grid-cols-3`}>
      {cells.map((cell, index) => (
        <StatCell
          key={cell.label}
          label={cell.label}
          value={cell.value}
          tone={cell.tone}
          index={index}
          cellCount={cells.length}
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
  index,
  cellCount,
  mobileColumns = 2,
  valueSize = "md",
}: {
  label: string;
  value: ReactNode;
  tone?: string;
  index: number;
  cellCount: number;
  mobileColumns?: 1 | 2;
  valueSize?: "md" | "lg";
}) {
  const mobileLastRowStart = cellCount - (cellCount % mobileColumns || mobileColumns);
  const desktopLastRowStart = cellCount - (cellCount % DESKTOP_COLUMNS || DESKTOP_COLUMNS);
  const isLastMobileColumn = mobileColumns === 1 || (index + 1) % mobileColumns === 0 || index === cellCount - 1;
  const isLastDesktopColumn = (index + 1) % DESKTOP_COLUMNS === 0 || index === cellCount - 1;
  const mobileRightBorderClass = isLastMobileColumn ? "border-r-0" : "";
  const mobileBottomBorderClass = index >= mobileLastRowStart ? "border-b-0" : "";
  const desktopRightBorderClass = isLastDesktopColumn ? "sm:border-r-0" : "sm:border-r";
  const desktopBottomBorderClass = index >= desktopLastRowStart ? "sm:border-b-0" : "sm:border-b";
  const valueSizeClass = valueSize === "lg" ? "text-3xl" : "text-2xl";

  return (
    <div
      className={`border-b border-r border-border p-4 ${mobileRightBorderClass} ${mobileBottomBorderClass} ${desktopRightBorderClass} ${desktopBottomBorderClass}`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">{label}</div>
      <div className={`mt-2 font-mono ${valueSizeClass} font-semibold ${tone}`}>{value}</div>
    </div>
  );
}

export function formatDate(date: string | null): string {
  return formatBmcDate(date).label;
}

export function DateText({ date }: { date: string | null }) {
  const formatted = formatBmcDate(date);

  return <span title={formatted.title}>{formatted.label}</span>;
}
