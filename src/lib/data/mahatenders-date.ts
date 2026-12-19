const MAHATENDERS_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Mahatenders publishes civil times in IST. Reject calendar rollovers before applying the offset. */
export function parseIstClosingTimestamp(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  const [, day, monthName, year, hourText, minuteText, meridiem] = match;
  const month = MAHATENDERS_MONTHS.indexOf(monthName.toLowerCase());
  let hour = Number(hourText);
  if (month === -1 || hour < 1 || hour > 12 || Number(minuteText) > 59) return null;
  hour = (hour % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0);

  const ms = Date.UTC(Number(year), month, Number(day), hour, Number(minuteText));
  return new Date(ms).getUTCDate() === Number(day) ? ms - 330 * 60_000 : null;
}
