import { promises as fs } from "node:fs";
import {
  applyPublicIds,
  mergeSnapshotIntoLedger,
  serializeLedger,
} from "../src/lib/data/ledger";
import type { DataSnapshot } from "../src/lib/data/pipeline";
import { loadStaticLedger } from "../src/lib/data/static-load";
import { recordSnapshot } from "../src/lib/data/trend";
import type { Meta } from "../src/lib/data/types";
import { assertSafeReplacement } from "../src/lib/data/validation";
import {
  fetchBmcDataSnapshot,
  fetchCloudDataSnapshot,
  formatBytes,
  serializeDataSnapshot,
  type SerializedSnapshot,
} from "../src/lib/data/refresh-server";
import { writeDataFiles } from "./write-data-files";

async function main(): Promise<void> {
  const snapshot = await loadSnapshot();
  const previous = loadStaticLedger();
  const meta = await readMeta();
  if (previous?.updatedAt !== meta?.scrapedAt) {
    throw new Error("Existing ledger and snapshot disagree. Restore the last data commit before refreshing.");
  }

  const { ledger, publicIds } = mergeSnapshotIntoLedger(
    previous,
    snapshot.projects,
    snapshot.meta.scrapedAt,
  );
  applyPublicIds(snapshot.projects, snapshot.roads, publicIds);
  if (previous && meta) assertSafeReplacement(snapshot, previous, meta);
  snapshot.meta.trend = recordSnapshot(meta?.trend ?? [], snapshot.projects, snapshot.meta.scrapedAt);
  const serialized = serializeDataSnapshot(snapshot);
  await writeDataFiles("public/data", { "ledger.json": serializeLedger(ledger), ...serialized.files });
  printSummary(snapshot, serialized.sizes);
}

async function readMeta(): Promise<Meta | null> {
  try {
    return JSON.parse(await fs.readFile("public/data/meta.json", "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function loadSnapshot(): Promise<DataSnapshot> {
  const proxyUrl = process.env.BMC_REFRESH_PROXY_URL;
  if (!proxyUrl) return fetchBmcDataSnapshot();

  return fetchCloudDataSnapshot(proxyUrl, process.env.BMC_REFRESH_PROXY_TOKEN ?? "");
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
