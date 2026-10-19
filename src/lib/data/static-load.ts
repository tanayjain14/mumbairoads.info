import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProjectLedger } from "./ledger";
import type { ActiveTender, ActiveTendersFile, Meta, Project } from "./types";

export interface StaticRoadData {
  projects: Project[];
  meta: Meta;
}

export interface StaticActiveTenders {
  tenders: ActiveTender[];
  scrapedAt: string | null;
}

let cachedData: StaticRoadData | null = null;

export function loadStaticRoadData(): StaticRoadData {
  cachedData ??= {
    projects: JSON.parse(readDataFile("projects.json")) as Project[],
    meta: JSON.parse(readDataFile("meta.json")) as Meta,
  };

  return cachedData;
}

let cachedLedger: ProjectLedger | null | undefined;

/** The project history ledger (decisions.md D-20); absent only before the first ledger refresh. */
export function loadStaticLedger(): ProjectLedger | null {
  if (cachedLedger === undefined) {
    try {
      cachedLedger = JSON.parse(readDataFile("ledger.json")) as ProjectLedger;
    } catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "ENOENT") throw cause;
      cachedLedger = null;
    }
  }

  return cachedLedger;
}

/**
 * Active tenders come from a separate scraper that can fail independently (decisions.md D-5),
 * so a missing or malformed file degrades to an empty list instead of failing the build.
 */
export function loadStaticActiveTenders(): StaticActiveTenders {
  try {
    const file = JSON.parse(readDataFile("tenders-active.json")) as Partial<ActiveTendersFile>;
    if (!Array.isArray(file.tenders)) {
      throw new Error("tenders-active.json has no tenders array");
    }

    return { tenders: file.tenders, scrapedAt: typeof file.scrapedAt === "string" ? file.scrapedAt : null };
  } catch (cause) {
    console.warn("Active tender data could not be loaded; rendering without open tenders.", cause);
    return { tenders: [], scrapedAt: null };
  }
}

/**
 * Content-addressed URL for the road geometry, so browsers can cache it indefinitely and a
 * new snapshot is never mixed with an old cached copy.
 */
export function roadsGeoJsonUrl(): string {
  const digest = createHash("sha256").update(readDataFile("roads.geojson")).digest("hex");
  return `/data/roads.geojson?v=${digest.slice(0, 16)}`;
}

function readDataFile(fileName: string): string {
  return readFileSync(path.join(process.cwd(), "public", "data", fileName), "utf8");
}
