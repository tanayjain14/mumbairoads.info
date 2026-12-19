import { readBoundedResponseText } from "../src/lib/data/refresh-http.mjs";

const [url, timestampField = "scrapedAt", maxAgeHoursText = "36"] = process.argv.slice(2);

if (!url) {
  throw new Error("Usage: node scripts/check-data-freshness.mjs <url> [timestamp-field] [max-age-hours]");
}

const maxAgeHours = Number(maxAgeHoursText);
if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
  throw new Error(`Invalid maximum age: ${maxAgeHoursText}`);
}

const response = await fetch(url, {
  redirect: "error",
  cache: "no-store",
  headers: { "Cache-Control": "no-cache" },
  signal: AbortSignal.timeout(30_000),
});

const payload = JSON.parse(await readBoundedResponseText(response, url, 1024 * 1024));
const timestamp = payload?.[timestampField];
const refreshedAt = typeof timestamp === "string" ? Date.parse(timestamp) : Number.NaN;
if (!Number.isFinite(refreshedAt) || new Date(refreshedAt).toISOString() !== timestamp) {
  throw new Error(`${url} does not contain a valid ${timestampField} timestamp`);
}

const ageHours = (Date.now() - refreshedAt) / 3_600_000;
if (ageHours < 0) {
  throw new Error(`${url} reports a future ${timestampField} timestamp (${timestamp})`);
}
if (ageHours > maxAgeHours) {
  throw new Error(
    `${url} is stale: ${timestampField}=${timestamp}, age=${ageHours.toFixed(1)}h, limit=${maxAgeHours}h`,
  );
}

const pathname = new URL(url).pathname;
if (pathname.endsWith("/tenders-active.json")) {
  if (payload.source !== "https://mahatenders.gov.in" || !Array.isArray(payload.tenders) ||
      !payload.tenders.every((row) => row?.tenderId && row.title && row.closingDate)) {
    throw new Error(`${url} does not contain a tender listing`);
  }
} else if (pathname.endsWith("/meta.json")) {
  const counts = payload.counts;
  if (!(counts?.projects > 0 && counts.matchedFeatures > 0 &&
        counts.matchedFeatures + counts.unmatchedFeatures === counts.features)) {
    throw new Error(`${url} does not contain consistent road counts`);
  }
}

console.log(`${url} is fresh: ${timestampField}=${timestamp}, age=${ageHours.toFixed(1)}h`);
