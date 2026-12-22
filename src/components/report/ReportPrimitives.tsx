import type { ReactNode } from "react";
import Link from "next/link";
import PageView from "@/components/PageView";
import SiteTitle from "@/components/SiteTitle";
import ThemeToggle from "@/components/ThemeToggle";
import { formatBmcDate, formatTimestampIST } from "@/lib/format";

/** The bar, background and column shared by every page except the map. */
export function ReportPage({ path, article = false, children }: { path?: string; article?: boolean; children: ReactNode }) {
  const width = article ? "max-w-3xl" : "max-w-6xl";
  return (
    <main className={`min-h-dvh text-text-primary ${article ? "bg-surface" : "bg-background"}`}>
      {path && <PageView path={path} />}
      <div className="border-b border-border bg-surface px-5 md:px-8">
        <div className={`mx-auto flex h-16 items-center justify-between gap-4 ${width}`}>
          <Link href="/" className="site-title min-h-11">
            <SiteTitle />
          </Link>
          <ThemeToggle />
        </div>
      </div>
      <div className="px-5 pb-12 pt-8 md:px-8 md:pt-12">
        <div className={`mx-auto ${width}`}>{children}</div>
      </div>
    </main>
  );
}

export function ReportHeading({ title, asOf, children }: { title: ReactNode; asOf: string; children?: ReactNode }) {
  return (
    <header className="mb-8">
      <p className="text-xs text-text-muted">
        As of <span className="font-medium text-text-secondary">{formatTimestampIST(asOf)}</span>
      </p>
      <h1 className="mt-2 max-w-4xl text-[clamp(28px,4.4vw,42px)] font-semibold leading-[1.1] tracking-[-0.035em]">{title}</h1>
      {children}
    </header>
  );
}

export function ReportFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="mt-8 flex flex-wrap gap-2">
      <Link href="/" className="btn">
        Back to Mumbai Roads Monitor
      </Link>
      {children}
    </footer>
  );
}

export function ReportCard({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="card min-w-0 self-start overflow-hidden">
      <div className="px-5 py-4">
        <h2 className="card-title">{title}</h2>
        {note && <p className="mt-1.5 text-xs leading-5 text-text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

interface StatCellItem {
  label: string;
  value: string;
  tone?: string;
}

/** Cells share one outline; the one-pixel gaps show the border colour through as dividers. */
export function StatsGrid({ cells, mobileColumns = 2 }: { cells: StatCellItem[]; mobileColumns?: 1 | 2 }) {
  return (
    <section
      className={`card grid gap-px overflow-hidden bg-border-muted sm:grid-cols-(--columns) ${
        mobileColumns === 1 ? "grid-cols-1" : "grid-cols-2"
      }`}
      style={{ "--columns": `repeat(${Math.min(cells.length, 4)}, minmax(0, 1fr))` } as React.CSSProperties}
    >
      {cells.map(({ label, value, tone = "" }) => (
        <div key={label} className="bg-surface px-5 py-4 max-sm:odd:last:col-span-full">
          <div className="text-xs font-medium text-text-secondary">{label}</div>
          <div className={`mt-1.5 text-[28px] font-[550] leading-8 tracking-[-0.035em] ${tone}`}>{value}</div>
        </div>
      ))}
    </section>
  );
}

export function formatDate(date: string | null): string {
  return formatBmcDate(date).label;
}

export function DateText({ date }: { date: string | null }) {
  const formatted = formatBmcDate(date);

  return <span title={formatted.title}>{formatted.label}</span>;
}
