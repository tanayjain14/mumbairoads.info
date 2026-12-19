import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const IST_OFFSET_MS = 330 * 60 * 1000;

function istDate(instantMs) {
  return new Date(instantMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** True when the snapshot was scraped on the current IST calendar day. */
export function refreshedToday(scrapedAt, nowMs = Date.now()) {
  const scrapedMs = typeof scrapedAt === "string" ? Date.parse(scrapedAt) : Number.NaN;
  return Number.isFinite(scrapedMs) && scrapedMs <= nowMs && istDate(scrapedMs) === istDate(nowMs);
}

function readSnapshot(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    // A missing or broken file needs a refresh and must not block the other feed.
    if (error.code === "ENOENT" || error instanceof SyntaxError) return null;
    throw error;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const now = Date.now();
  const roads = readSnapshot("public/data/meta.json");
  const tenders = readSnapshot("public/data/tenders-active.json");
  console.log(`bmc-today=${refreshedToday(roads?.scrapedAt, now)}`);
  console.log(`tenders-today=${Array.isArray(tenders?.tenders) && refreshedToday(tenders.scrapedAt, now)}`);
}
