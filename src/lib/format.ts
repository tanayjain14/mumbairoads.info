export function formatTimestampIST(timestamp: string | undefined): string {
  if (!timestamp) return "Unavailable";

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;

  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)} IST`;
}

const istDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatDateIST(timestamp: string | null | undefined): string | null {
  if (!timestamp) return null;

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;

  return istDateFormatter.format(date);
}

export function formatCurrency(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

const bmcDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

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
  const currentYear = new Date().getFullYear();

  if (year < 2015 || year > currentYear + 3) return malformedBmcDate(date);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return malformedBmcDate(date);
  }

  return { label: bmcDateFormatter.format(parsed), isMalformed: false };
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
