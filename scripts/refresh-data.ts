import { promises as fs } from "node:fs";
import path from "node:path";
import {
  applyPublicIds,
  mergeSnapshotIntoLedger,
  serializeLedger,
  type ProjectLedger,
} from "../src/lib/data/ledger";
import type { DataSnapshot } from "../src/lib/data/pipeline";
import { assertValidSnapshot } from "../src/lib/data/validation";
import {
  fetchBmcDataSnapshot,
  fetchCloudDataSnapshot,
  formatBytes,
  serializeDataSnapshot,
  type SerializedSnapshot,
} from "../src/lib/data/refresh-server";

const LEDGER_FILE = "ledger.json";

async function main(): Promise<void> {
  const snapshot = await loadSnapshot();
  const { ledger, publicIds } = mergeSnapshotIntoLedger(
    await readLedger(),
    snapshot.projects,
    snapshot.meta.scrapedAt,
  );
  applyPublicIds(snapshot.projects, snapshot.roads, publicIds);
  const serialized = serializeDataSnapshot(snapshot);
  snapshot.meta = serialized.meta;

  assertValidSnapshot(snapshot);
  await writeSnapshotFiles({ ...serialized.files, [LEDGER_FILE]: serializeLedger(ledger) });
  printSummary(snapshot, serialized.sizes);
}

/** The ledger is the site's memory of BMC's records; a missing file starts a new one. */
async function readLedger(): Promise<ProjectLedger | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(process.cwd(), "public", "data", LEDGER_FILE), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function loadSnapshot(): Promise<DataSnapshot> {
  const proxyUrl = process.env.BMC_REFRESH_PROXY_URL;
  if (!proxyUrl) return fetchBmcDataSnapshot();

  console.log(`Fetching validated snapshot from cloud proxy ${new URL(proxyUrl).origin}`);
  return fetchCloudDataSnapshot(proxyUrl, process.env.BMC_REFRESH_PROXY_TOKEN ?? "");
}

async function writeSnapshotFiles(files: Record<string, string>): Promise<void> {
  const publicDir = path.join(process.cwd(), "public");
  const dataDir = path.join(publicDir, "data");

  await fs.mkdir(publicDir, { recursive: true });
  const tempDir = await fs.mkdtemp(path.join(publicDir, ".data-refresh-"));

  try {
    await Promise.all(
      Object.entries(files).map(([filename, contents]) =>
        fs.writeFile(path.join(tempDir, filename), contents),
      ),
    );

    await fs.mkdir(dataDir, { recursive: true });
    await Promise.all(
      Object.keys(files).map((filename) =>
        fs.rename(path.join(tempDir, filename), path.join(dataDir, filename)),
      ),
    );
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
    `Join tiers: tier1=${snapshot.joinStats.tier1}, tier2=${snapshot.joinStats.tier2}, ambiguous=${snapshot.joinStats.ambiguous}, unmatched=${snapshot.joinStats.unmatched}, duplicate geometry dropped=${snapshot.joinStats.duplicates}`,
  );
  console.log(`Projects with geometry: ${snapshot.meta.counts.projectsWithGeometry}`);
  console.log(`Deleted projects kept: ${snapshot.meta.counts.deletedProjects}`);
  console.log(
    `Sizes: roads.geojson=${formatBytes(sizes.roads)}, projects.json=${formatBytes(
      sizes.projects,
    )}, meta.json=${formatBytes(sizes.meta)}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
