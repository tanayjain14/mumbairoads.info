import { promises as fs } from "node:fs";
import path from "node:path";
import type { DataSnapshot } from "../src/lib/data/pipeline";
import { assertValidSnapshot } from "../src/lib/data/validation";
import {
  DATA_OUTPUT_FILES,
  fetchBmcDataSnapshot,
  fetchCloudDataSnapshot,
  formatBytes,
  serializeDataSnapshot,
  type SerializedSnapshot,
} from "../src/lib/data/refresh-server";

async function main(): Promise<void> {
  const snapshot = await loadSnapshot();
  const serialized = serializeDataSnapshot(snapshot);
  snapshot.meta = serialized.meta;

  assertValidSnapshot(snapshot);
  await writeSnapshotFiles(serialized);
  printSummary(snapshot, serialized.sizes);
}

function loadSnapshot(): Promise<DataSnapshot> {
  const proxyUrl = process.env.BMC_REFRESH_PROXY_URL;
  if (!proxyUrl) return fetchBmcDataSnapshot();

  console.log(`Fetching validated snapshot from cloud proxy ${new URL(proxyUrl).origin}`);
  return fetchCloudDataSnapshot(proxyUrl, process.env.BMC_REFRESH_PROXY_TOKEN ?? "");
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
    await Promise.all(
      Object.values(DATA_OUTPUT_FILES).map((filename) =>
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
