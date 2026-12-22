import { useState } from "react";
import { formatChange, type Metric, type Week } from "@/lib/data/trend";
import { formatBmcDate } from "@/lib/format";

const labels = { projects: "Projects", completed: "Completed", overdue: "Overdue", km: "Disrupted km" };

/** Values and dates share the button's height, so the steps use the band between them. */
function stepTop(value: number, known: number[]) {
  const low = Math.min(...known);
  const range = Math.max(...known) - low;
  return range ? 62 - ((value - low) / range) * 56 : 34;
}

export default function CityTrend({ weeks }: { weeks: Week[] }) {
  const [metric, setMetric] = useState<Metric>("overdue");
  const latest = weeks.length - 1;
  const [index, setIndex] = useState(latest);
  const values = weeks.map(({ sample }) => sample?.[metric]);
  const known = values.filter((v) => v != null);
  const change = formatChange(weeks, metric);
  const figure = (value: number) => (metric === "km" ? value.toFixed(1) : value.toLocaleString("en-IN"));
  const read = (i: number) => {
    const value = values[i];
    return value == null ? "Unavailable" : figure(value) + (metric === "km" ? " km" : "");
  };
  return (
    <section aria-label="Trend" className="card report-card">
      <div className="flex items-center justify-between gap-1">
        <h2 className="card-title">Trend</h2>
        <select
          className="field select-control"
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
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-1 text-xs text-text-muted">
        <span aria-live="polite">
          {formatBmcDate(weeks[index].date).label} · <b className="font-semibold text-text-primary">{read(index)}</b>
        </span>
        {index === latest && <span>{change == null ? "4-week change unavailable" : `${change} in 4 weeks`}</span>}
      </div>
      {known.length < 2 ? (
        <p className="mt-2 text-sm">Not enough comparable snapshots.</p>
      ) : (
        <div className="weekly-chart" data-metric={metric} onMouseLeave={() => setIndex(latest)}>
          {weeks.map(({ date }, i) => {
            const value = values[i];
            const day = formatBmcDate(date).label;
            return (
              <button
                key={date}
                aria-label={`${day}: ${read(i)}`}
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
                {value == null ? "–" : <b style={{ top: `${stepTop(value, known)}%` }}>{figure(value)}</b>}
                {i % 4 === 0 && <span>{day.slice(0, -5)}</span>}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
