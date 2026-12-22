import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProjectLedger } from "./ledger";
import type { Meta, Project, RoadsGeoJson } from "./types";

export interface StaticRoadData {
  projects: Project[];
  meta: Meta;
}

let cachedData: StaticRoadData | null = null;

export function loadStaticRoadData(): StaticRoadData {
  cachedData ??= {
    projects: JSON.parse(readDataFile("projects.json")) as Project[],
    meta: JSON.parse(readDataFile("meta.json")) as Meta,
  };

  return cachedData;
}

export function loadStaticRoads(): RoadsGeoJson {
  return JSON.parse(readDataFile("roads.geojson")) as RoadsGeoJson;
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
