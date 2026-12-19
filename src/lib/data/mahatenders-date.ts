const MAHATENDERS_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Parses a mahatenders closing date into UTC epoch milliseconds for stable ascending sort order.
 * Invalid or unrecognized dates sort last by returning Number.MAX_SAFE_INTEGER.
 */
export function parseMahatendersClosingMs(value: string): number {
  const match = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2})\s+(AM|PM)$/);
  if (!match) return Number.MAX_SAFE_INTEGER;

  const [, day, monthName, year, hourText, minuteText, meridiem] = match;
  const month = MAHATENDERS_MONTHS.indexOf(monthName.toLowerCase());
  let hour = Number(hourText);
  if (month === -1 || hour < 1 || hour > 12 || Number(minuteText) > 59) return Number.MAX_SAFE_INTEGER;
  if (meridiem === "PM" && hour !== 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;

  const ms = Date.UTC(Number(year), month, Number(day), hour, Number(minuteText));
  return new Date(ms).getUTCDate() === Number(day) ? ms : Number.MAX_SAFE_INTEGER;
}
