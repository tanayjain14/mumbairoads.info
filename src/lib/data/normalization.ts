import { istDateOfInstant } from "./derive";
import type { BmcStatus } from "./types";

export const BMC_STATUSES: readonly BmcStatus[] = [
  "In Progress",
  "Completed",
  "Not Started",
  "On Hold",
  "Deleted",
];

const BMC_STATUS_SET = new Set<string>(BMC_STATUSES);
const WORK_CODE_SUFFIX_RE = /[\s.]*([A-Z]{1,2}-\d+)\.?\s*$/;

export interface ContractorCanonical {
  contractor: string;
  contractorRaw: string;
  workCode: string | null;
}

export interface WardCanonical {
  ward: string | null;
  zone: string | null;
}

export function isBmcStatus(value: unknown): value is BmcStatus {
  return typeof value === "string" && BMC_STATUS_SET.has(value);
}

export function normalizeBmcStatus(value: unknown, context: string): BmcStatus {
  if (isBmcStatus(value)) {
    return value;
  }

  throw new Error(`Unknown BMC status for ${context}: ${String(value)}`);
}

export function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

export function normalizeWorkCode(value: unknown): string | null {
  const text = nonEmptyString(value);
  if (!text) {
    return null;
  }

  const match = text.toUpperCase().match(/[A-Z]{1,2}-\d+/);
  return match?.[0] ?? null;
}

export function canonicalizeContractor(
  contractorName: unknown,
  fallbackWorkCode?: unknown,
): ContractorCanonical {
  const contractorRaw = typeof contractorName === "string" ? contractorName : "";
  const suffixMatch = contractorRaw.match(WORK_CODE_SUFFIX_RE);
  const workCode =
    normalizeWorkCode(suffixMatch?.[1]) ?? normalizeWorkCode(fallbackWorkCode);
  const withoutWorkCode = suffixMatch
    ? contractorRaw.slice(0, suffixMatch.index).trim()
    : contractorRaw.trim();

  const contractor = withoutWorkCode.replace(/\./g, "").replace(/\s+/g, " ").trim();

  return {
    contractor,
    contractorRaw,
    workCode,
  };
}

export function canonicalizeWard(value: unknown): WardCanonical {
  if (typeof value === "string" || typeof value === "number") {
    return {
      ward: normalizeWardCode(value),
      zone: null,
    };
  }

  if (!isRecord(value)) {
    return {
      ward: null,
      zone: null,
    };
  }

  return {
    ward: normalizeWardCode(value.wardName),
    zone: canonicalizeZone(value.zoneName ?? value.Zone ?? value.zoneNameIT ?? value.ZoneIT),
  };
}

export function normalizeWardCode(value: unknown): string | null {
  const text = nonEmptyString(value);
  if (!text) {
    return null;
  }

  return text.toUpperCase().replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ");
}

export function canonicalizeZone(value: unknown): string | null {
  const text = nonEmptyString(value);
  if (!text) {
    return null;
  }

  const upper = text.toUpperCase();
  if (/\bCITY\b/.test(upper)) {
    return "City";
  }
  if (/\bWS\b/.test(upper) || /\bWESTERN\b/.test(upper)) {
    return "WS";
  }
  if (/\bES\b/.test(upper) || /\bEASTERN\b/.test(upper)) {
    return "ES";
  }

  return text;
}

export function toIsoDate(value: unknown): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    value = value.toISOString();
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  if (!match) return null;
  // Date.parse silently rolls e.g. 31 April into May. Check the source day before converting an instant.
  const [, day, offset] = match;
  const midnight = new Date(day);
  if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) return null;
  if (!offset || Number(day.slice(0, 4)) < EARLIEST_PLAUSIBLE_BMC_YEAR) return day;
  return Number.isNaN(Date.parse(text)) ? null : istDateOfInstant(text);
}

/**
 * BMC road programme dates fall between 2015 and a few years ahead of the scrape. Anything outside
 * that window (BMC has sent 0001-01-01 and 0206-03-28) is a data-entry slip, so it is excluded from
 * calculations rather than guessed at; the raw value is kept for display.
 */
export const EARLIEST_PLAUSIBLE_BMC_YEAR = 2015;
export const PLAUSIBLE_BMC_YEARS_AHEAD = 3;

export interface BmcDate {
  date: string | null;
  malformed: string | null;
}

export function toBmcDate(value: unknown, referenceYear: number): BmcDate {
  const iso = toIsoDate(value);
  if (iso === null) {
    return { date: null, malformed: value instanceof Date ? null : nonEmptyString(value) };
  }

  return isPlausibleBmcYear(Number(iso.slice(0, 4)), referenceYear)
    ? { date: iso, malformed: null }
    : { date: null, malformed: iso };
}

export function isPlausibleBmcYear(year: number, referenceYear: number): boolean {
  return year >= EARLIEST_PLAUSIBLE_BMC_YEAR && year <= referenceYear + PLAUSIBLE_BMC_YEARS_AHEAD;
}

export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toPercentProgress(value: unknown): number | null {
  const parsed = toFiniteNumber(value);
  return parsed !== null && parsed >= 0 && parsed <= 100 ? parsed : null;
}

export function normalizeNameForJoin(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugPart(value: unknown): string {
  const text = nonEmptyString(value) ?? "x";
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "x"
  );
}

export function projectSlugId(
  roadName: string | null,
  ward: string | null,
  startDate: string | null,
): string {
  return [roadName, ward, startDate].map((part) => slugPart(part ?? "x")).join("-");
}

export function roundCoordinate(value: number): number {
  return Number(value.toFixed(5));
}

export function stableHash(input: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(36);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
