import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const IST_OFFSET_MS = 330 * 60 * 1000;

function istDate(instantMs) {
  return new Date(instantMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** True when the snapshot was scraped on the current IST calendar day. */
export function refreshedToday(scrapedAt, nowMs = Date.now()) {
  const scrapedMs = Date.parse(scrapedAt);
  return Number.isFinite(scrapedMs) && istDate(scrapedMs) === istDate(nowMs);
}

// The scheduled refresh is a fallback for the Vercel cron trigger; it prints a GitHub Actions
// output so the workflow can skip a day that is already refreshed.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const metaPath = process.argv[2] ?? "public/data/meta.json";
  const { scrapedAt } = JSON.parse(readFileSync(metaPath, "utf8"));
  console.log(`refreshed-today=${refreshedToday(scrapedAt)}`);
}
