// BMC's public roads APIs currently serve a self-signed TLS certificate.
// Scope the bypass to this one refresh process; do not move it into app code.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

import { promises as fs } from "node:fs";
import path from "node:path";
import {
  buildDataSnapshot,
  PROJECTS_SOURCE_URL,
  ROAD_LAYER_SOURCE_URL,
  type DataSnapshot,
} from "../src/lib/data/pipeline";
import { assertValidSnapshot } from "../src/lib/data/validation";

const FETCH_ATTEMPTS = 3;
const FETCH_TIMEOUT_MS = 90_000;
const OUTPUT_FILES = {
  roads: "roads.geojson",
  projects: "projects.json",
  meta: "meta.json",
} as const;

interface SerializedSnapshot {
  files: Record<(typeof OUTPUT_FILES)[keyof typeof OUTPUT_FILES], string>;
  sizes: {
    roads: number;
    projects: number;
    meta: number;
  };
  meta: DataSnapshot["meta"];
}

async function main(): Promise<void> {
  const scrapedAt = new Date().toISOString();
  const [projectsPayload, roadLayerPayload] = await Promise.all([
    fetchJson(PROJECTS_SOURCE_URL, "projects"),
    fetchJson(ROAD_LAYER_SOURCE_URL, "road layer"),
  ]);

  const snapshot = buildDataSnapshot(projectsPayload, roadLayerPayload, {
    scrapedAt,
    sources: {
      projects: PROJECTS_SOURCE_URL,
      roadLayer: ROAD_LAYER_SOURCE_URL,
    },
  });
  const serialized = serializeSnapshot(snapshot);
  snapshot.meta = serialized.meta;

  assertValidSnapshot(snapshot);
  await writeSnapshotFiles(serialized);
  printSummary(snapshot, serialized.sizes);
}

async function fetchJson(url: string, label: string): Promise<unknown> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
    try {
      console.log(`Fetching ${label} (${attempt}/${FETCH_ATTEMPTS})`);
      const response = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const text = await response.text();
      return JSON.parse(text) as unknown;
    } catch (error) {
      lastError = error;
      if (attempt === FETCH_ATTEMPTS) {
        break;
      }

      const backoffMs = 1_000 * 2 ** (attempt - 1);
      console.warn(
        `Fetch ${label} attempt ${attempt} failed: ${errorMessage(error)}; retrying in ${backoffMs}ms`,
      );
      await sleep(backoffMs);
    }
  }

  throw new Error(
    `Failed to fetch ${label} after ${FETCH_ATTEMPTS} attempts: ${errorMessage(lastError)}`,
  );
}

function serializeSnapshot(snapshot: DataSnapshot): SerializedSnapshot {
  const roadsJson = `${JSON.stringify(snapshot.roads)}\n`;
  const projectsJson = `${JSON.stringify(snapshot.projects, null, 2)}\n`;
  const baseNotes = snapshot.meta.validation.notes.filter(
    (note) => !note.startsWith("Output byte sizes:"),
  );
  let meta = snapshot.meta;
  let previousSizeNote: string | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const metaJson = `${JSON.stringify(meta, null, 2)}\n`;
    const sizes = {
      roads: Buffer.byteLength(roadsJson),
      projects: Buffer.byteLength(projectsJson),
      meta: Buffer.byteLength(metaJson),
    };
    const sizeNote = `Output byte sizes: roads.geojson=${sizes.roads}, projects.json=${sizes.projects}, meta.json=${sizes.meta}.`;

    if (sizeNote === previousSizeNote) {
      return {
        files: {
          [OUTPUT_FILES.roads]: roadsJson,
          [OUTPUT_FILES.projects]: projectsJson,
          [OUTPUT_FILES.meta]: metaJson,
        },
        sizes,
        meta,
      };
    }

    previousSizeNote = sizeNote;
    meta = {
      ...snapshot.meta,
      validation: {
        ...snapshot.meta.validation,
        notes: [...baseNotes, sizeNote],
      },
    };
  }

  const metaJson = `${JSON.stringify(meta, null, 2)}\n`;
  return {
    files: {
      [OUTPUT_FILES.roads]: roadsJson,
      [OUTPUT_FILES.projects]: projectsJson,
      [OUTPUT_FILES.meta]: metaJson,
    },
    sizes: {
      roads: Buffer.byteLength(roadsJson),
      projects: Buffer.byteLength(projectsJson),
      meta: Buffer.byteLength(metaJson),
    },
    meta,
  };
}

async function writeSnapshotFiles(serialized: SerializedSnapshot): Promise<void> {
  const publicDir = path.join(process.cwd(), "public");
  const dataDir = path.join(publicDir, "data");

  await fs.mkdir(publicDir, { recursive: true });
  const tempDir = await fs.mkdtemp(path.join(publicDir, ".data-refresh-"));

  try {
    await Promise.all(
      Object.entries(serialized.files).map(([filename, contents]) =>
        fs.writeFile(path.join(tempDir, filename), contents),
      ),
    );

    await fs.mkdir(dataDir, { recursive: true });

    for (const filename of Object.keys(serialized.files)) {
      await fs.rename(path.join(tempDir, filename), path.join(dataDir, filename));
    }
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

function printSummary(snapshot: DataSnapshot, sizes: SerializedSnapshot["sizes"]): void {
  const matchRate = `${(snapshot.meta.validation.joinMatchRate * 100).toFixed(2)}%`;

  console.log("");
  console.log("Data refresh complete");
  console.log(`Projects: ${snapshot.meta.counts.projects}`);
  console.log(`Road features: ${snapshot.meta.counts.features}`);
  console.log(
    `Matched features: ${snapshot.meta.counts.matchedFeatures}/${snapshot.meta.counts.features} (${matchRate})`,
  );
  console.log(
    `Join tiers: tier1=${snapshot.joinStats.tier1}, tier2=${snapshot.joinStats.tier2}, ambiguous=${snapshot.joinStats.ambiguous}, unmatched=${snapshot.joinStats.unmatched}`,
  );
  console.log(`Projects with geometry: ${snapshot.meta.counts.projectsWithGeometry}`);
  console.log(`Deleted projects kept: ${snapshot.meta.counts.deletedProjects}`);
  console.log(
    `Sizes: roads.geojson=${formatBytes(sizes.roads)}, projects.json=${formatBytes(
      sizes.projects,
    )}, meta.json=${formatBytes(sizes.meta)}`,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  return `${(bytes / 1024).toFixed(1)} KB`;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
