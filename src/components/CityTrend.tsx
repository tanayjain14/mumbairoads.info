import { useState } from "react";
import { formatChange, type Metric, type Week } from "@/lib/data/trend";
import { formatBmcDate } from "@/lib/format";

const labels = { projects: "Projects", completed: "Completed", overdue: "Overdue", km: "Disrupted km" };

function series(weeks: Week[], metric: Metric) {
  const values = weeks.map(({ sample }) => sample?.[metric]);
  const known = values.filter((v) => v != null);
  const low = Math.min(...known);
  const range = Math.max(...known) - low;
  const y = (v: number) => (range ? 88 - ((v - low) / range) * 76 : 50);
  return { values, y, enough: known.length >= 2 };
}

export function TrendLine({ weeks, metric, compact = false }: { weeks: Week[]; metric: Metric; compact?: boolean }) {
  const { values, y, enough } = series(weeks, metric);
  const x = (i: number) => (i + 0.5) * 100;
  if (!enough) return null;
  return (
    <svg viewBox="0 0 900 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
      {values.map((v, i) => {
        const previous = values[i - 1];
        if (v == null || previous == null) return null;
        return (
          <line
            key={i}
            x1={x(i - 1)}
            y1={y(previous)}
            x2={x(i)}
            y2={y(v)}
            vectorEffect="non-scaling-stroke"
            stroke="currentColor"
            strokeWidth={compact ? 1.5 : 2}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

export default function CityTrend({ weeks }: { weeks: Week[] }) {
  const [metric, setMetric] = useState<Metric>("overdue");
  const [index, setIndex] = useState(weeks.length - 1);
  const { values, y, enough } = series(weeks, metric);
  const change = formatChange(weeks, metric);
  const read = (i: number) => {
    const value = values[i];
    if (value == null) return "Unavailable";
    return metric === "km" ? `${value.toFixed(1)} km` : value.toLocaleString("en-IN");
  };
  return (
    <section aria-label="Mumbai trend" className="report-card">
      <div className="flex items-center justify-between gap-1">
        <h2>Mumbai trend</h2>
        <select
          className="select-control"
          aria-label="Trend metric"
          value={metric}
          onChange={(e) => setMetric(e.target.value as Metric)}
        >
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-text-muted">
        <span aria-live="polite">
          {formatBmcDate(weeks[index].date).label} · <b className="text-text-primary">{read(index)}</b>
        </span>
        {index === weeks.length - 1 && (
          <span>{change == null ? "4-week change unavailable" : `${change} in 4 weeks`}</span>
        )}
      </div>
      {!enough ? (
        <p className="mt-2 text-sm">Not enough comparable snapshots.</p>
      ) : (
        <>
          <div
            className={`weekly-chart ${metric === "overdue" ? "text-accent-red" : "text-civic"}`}
            onMouseLeave={() => setIndex(weeks.length - 1)}
          >
            <TrendLine weeks={weeks} metric={metric} />
            <div className="absolute inset-0 flex">
              {weeks.map(({ date }, i) => {
                const v = values[i];
                return (
                  <button
                    key={date}
                    className="relative flex-1 hover:bg-civic/5"
                    aria-label={`${formatBmcDate(date).label}: ${read(i)}`}
                    aria-pressed={index === i}
                    onMouseEnter={() => setIndex(i)}
                    onFocus={() => setIndex(i)}
                    onClick={() => setIndex(i)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                        const next =
                          e.key === "ArrowRight"
                            ? e.currentTarget.nextElementSibling
                            : e.currentTarget.previousElementSibling;
                        if (next instanceof HTMLElement) next.focus();
                      }
                    }}
                  >
                    {v == null ? "–" : <i style={{ top: `${y(v)}%` }} />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-between text-[11px] text-text-muted">
            {[0, 4, 8].map((i) => (
              <span key={i}>
                {formatBmcDate(weeks[i].date).label.slice(0, -5)}: {read(i)}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
