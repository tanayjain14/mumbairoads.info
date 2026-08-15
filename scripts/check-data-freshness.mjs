const [url, timestampField = "scrapedAt", maxAgeHoursText = "36"] = process.argv.slice(2);

if (!url) {
  throw new Error("Usage: node scripts/check-data-freshness.mjs <url> [timestamp-field] [max-age-hours]");
}

const maxAgeHours = Number(maxAgeHoursText);
if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
  throw new Error(`Invalid maximum age: ${maxAgeHoursText}`);
}

const response = await fetch(url, {
  cache: "no-store",
  headers: { "Cache-Control": "no-cache" },
  signal: AbortSignal.timeout(30_000),
});

if (!response.ok) {
  throw new Error(`${url} returned HTTP ${response.status}`);
}

const payload = await response.json();
const timestamp = payload?.[timestampField];
const refreshedAt = typeof timestamp === "string" ? Date.parse(timestamp) : Number.NaN;
if (!Number.isFinite(refreshedAt)) {
  throw new Error(`${url} does not contain a valid ${timestampField} timestamp`);
}

const ageHours = (Date.now() - refreshedAt) / 3_600_000;
if (ageHours < -1) {
  throw new Error(`${url} reports a future ${timestampField} timestamp (${timestamp})`);
}
if (ageHours > maxAgeHours) {
  throw new Error(
    `${url} is stale: ${timestampField}=${timestamp}, age=${ageHours.toFixed(1)}h, limit=${maxAgeHours}h`,
  );
}

console.log(`${url} is fresh: ${timestampField}=${timestamp}, age=${ageHours.toFixed(1)}h`);
