import { isPlausibleBmcYear } from "@/lib/data/normalization";
import type { DisruptionStats } from "@/lib/data/types";

export function formatListedKm(km: number, count: number, missing: number): string {
  if (missing && missing === count) return "Unknown";
  const value = km > 0 && km < 0.05 ? "<0.1" : km.toFixed(1);
  return `${value} km${missing ? " (partial)" : ""}`;
}

export function formatDisruptedKm(stats: DisruptionStats): string {
  return formatListedKm(stats.total_disrupted_km, stats.active_count + stats.overdue_count, stats.disrupted_without_length);
}

export function formatCoverage(stats: DisruptionStats): string {
  const excluded = stats.listed_count - stats.total_projects;
  return [
    `${stats.listed_count.toLocaleString("en-IN")} listed`,
    excluded && `${excluded} excluded from totals (conflicting dates)`,
    stats.unmapped_count && `${stats.unmapped_count} without a map location`,
    stats.missing_deadline_count && `${stats.missing_deadline_count} without a deadline`,
    stats.active_without_deadline && `Active without a deadline: ${stats.active_without_deadline} of ${stats.active_count}`,
    stats.missing_pqc_count && `${stats.missing_pqc_count} in progress with no PQC percentage`,
    stats.disrupted_without_length && `Missing lengths in disrupted km: ${stats.disrupted_without_length}`,
  ].filter(Boolean).join(" · ");
}

// Dates are formatted by hand rather than with Intl.DateTimeFormat: ICU data differs between
// Node and browsers (e.g. "Sep" vs "Sept"), and server-rendered text must match hydration.
const MONTH_ABBREVIATIONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_OFFSET_MS = 330 * 60 * 1000;

interface CalendarParts {
  year: number;
  monthIndex: number;
  day: number;
}

function formatCalendarDate({ year, monthIndex, day }: CalendarParts): string {
  return `${day} ${MONTH_ABBREVIATIONS[monthIndex]} ${year}`;
}

function istParts(date: Date): CalendarParts & { hour: number; minute: number } {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    monthIndex: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

function parseInstant(timestamp: string | null | undefined): Date | null {
  if (!timestamp) return null;

  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Formats an ISO instant as e.g. "30 Sep 2026, 02:26 pm IST". */
export function formatTimestampIST(timestamp: string | undefined): string {
  if (!timestamp) return "Unavailable";

  const date = parseInstant(timestamp);
  if (!date) return timestamp;

  const parts = istParts(date);
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const meridiem = parts.hour < 12 ? "am" : "pm";
  const time = `${String(hour12).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")} ${meridiem}`;

  return `${formatCalendarDate(parts)}, ${time} IST`;
}

/** Formats an ISO instant as its IST calendar date, e.g. "6 Jul 2026"; null when invalid. */
export function formatDateIST(timestamp: string | null | undefined): string | null {
  const date = parseInstant(timestamp);
  return date ? formatCalendarDate(istParts(date)) : null;
}

export function formatCurrency(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

export const MALFORMED_BMC_DATE_LABEL = "N/A (malformed source date)";
export const INCONSISTENT_BMC_DATE_RANGE_LABEL = "BMC-listed dates are inconsistent for this record.";

export interface FormattedBmcDate {
  label: string;
  title?: string;
  isMalformed: boolean;
}

export function formatBmcDate(date: string | null): FormattedBmcDate {
  if (!date) return { label: "N/A", isMalformed: false };

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return malformedBmcDate(date);

  const [, rawYear, rawMonth, rawDay] = match;
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const day = Number(rawDay);
  if (!isPlausibleBmcYear(year, new Date().getFullYear())) return malformedBmcDate(date);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return malformedBmcDate(date);
  }

  return { label: formatCalendarDate({ year, monthIndex: month - 1, day }), isMalformed: false };
}

export function hasInconsistentBmcDateRange(startDate: string | null, endDate: string | null): boolean {
  if (!startDate || !endDate) return false;

  const start = formatBmcDate(startDate);
  const end = formatBmcDate(endDate);
  if (start.isMalformed || end.isMalformed) return false;

  return startDate > endDate;
}

export function bmcImageUrl(imagePath: string): string {
  const normalizedPath = imagePath.replace(/^\/+/, "");
  const encodedPath = normalizedPath.split("/").map(encodeURIComponent).join("/");
  return `https://roads.mcgm.gov.in:3000/${encodedPath}`;
}

function malformedBmcDate(rawValue: string): FormattedBmcDate {
  return {
    label: MALFORMED_BMC_DATE_LABEL,
    title: rawValue,
    isMalformed: true,
  };
}
