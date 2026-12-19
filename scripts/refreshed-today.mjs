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

function readRoadMeta() {
  try {
    return JSON.parse(readFileSync("public/data/meta.json", "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return null;
    throw error;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  console.log(`bmc-today=${refreshedToday(readRoadMeta()?.scrapedAt)}`);
}
