import { computeStats } from "./aggregate";
import { istDateOfInstant } from "./derive";
import type { CitySnapshot, DashboardProject } from "./types";

export type Metric = Exclude<keyof CitySnapshot, "date">;
export type Week = { date: string; sample?: CitySnapshot };

function weeksBefore(date: string, weeks: number) {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() - 7 * weeks);
  return day.toISOString().slice(0, 10);
}

/** Keep daily samples so tomorrow's comparison also has its own exact baseline. */
export function recordSnapshot(
  history: CitySnapshot[],
  projects: DashboardProject[],
  scrapedAt: string,
): CitySnapshot[] {
  const date = istDateOfInstant(scrapedAt);
  const oldest = weeksBefore(date, 8);
  const stats = computeStats(projects, date);
  return [
    ...history.filter((row) => row.date >= oldest && row.date < date),
    {
      date,
      projects: stats.total_projects,
      completed: stats.completed_count,
      overdue: stats.overdue_count,
      km: stats.disrupted_without_length ? null : Number(stats.total_disrupted_km.toFixed(6)),
    },
  ];
}

export function weeklyTrend(history: CitySnapshot[], date: string): Week[] {
  return Array.from({ length: 9 }, (_, index) => {
    const day = weeksBefore(date, 8 - index);
    return { date: day, sample: history.find((row) => row.date === day) };
  });
}

export function formatChange(weeks: Week[], metric: Metric): string | null {
  const then = weeks.at(-5)?.sample?.[metric];
  const now = weeks.at(-1)?.sample?.[metric];
  if (then == null || now == null) return null;
  const diff = now - then;
  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
  if (metric !== "km") return sign + Math.abs(diff);
  const km = Math.abs(diff);
  return `${sign}${km > 0 && km < 0.05 ? "<0.1" : km.toFixed(1)} km`;
}
