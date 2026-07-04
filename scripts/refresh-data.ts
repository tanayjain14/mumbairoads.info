import { promises as fs } from "node:fs";
import type { Socket } from "node:net";
import path from "node:path";
import type { TLSSocket } from "node:tls";
import { Agent, buildConnector } from "undici";
import {
  buildDataSnapshot,
  PROJECTS_SOURCE_URL,
  ROAD_LAYER_SOURCE_URL,
  type DataSnapshot,
} from "../src/lib/data/pipeline";
import { assertValidSnapshot } from "../src/lib/data/validation";

const FETCH_ATTEMPTS = 3;
const FETCH_TIMEOUT_MS = 90_000;
const MAX_RESPONSE_BYTES = 64 * 1024 * 1024;
const BMC_CERT_SHA256_FINGERPRINT =
  "AF:78:3D:E6:F8:8D:CE:9B:AD:00:8F:BE:85:AC:18:71:28:39:0F:FF:AE:6D:D7:99:A8:D2:60:1C:B3:84:BA:89";
const BMC_CERT_PIN_UPDATE_COMMAND =
  "echo | openssl s_client -connect roads.mcgm.gov.in:3000 -servername roads.mcgm.gov.in 2>/dev/null | openssl x509 -fingerprint -sha256 -noout";
const BMC_PUBLIC_DASHBOARD_URL = "https://roads.mcgm.gov.in/publicdashboard/";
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

const bmcConnector = buildConnector({
  // BMC currently serves an incomplete certificate chain. Keep this bypass scoped to this
  // connector and verify the exact leaf certificate fingerprint before using the socket.
  rejectUnauthorized: false,
  maxCachedSessions: 0,
});

const bmcDispatcher = new Agent({
  connect(options, callback) {
    bmcConnector(options, (error, socket) => {
      if (error) {
        callback(error, null);
        return;
      }

      const pinError = validateBmcCertificate(socket);
      if (pinError) {
        socket.destroy();
        callback(pinError, null);
        return;
      }

      callback(null, socket);
    });
  },
});

async function main(): Promise<void> {
  const scrapedAt = new Date().toISOString();
  const [projectsPayload, roadLayerPayload] = await Promise.all([
    fetchJson(PROJECTS_SOURCE_URL, "projects"),
    fetchJson(ROAD_LAYER_SOURCE_URL, "road layer"),
  ]);

  const snapshot = buildDataSnapshot(projectsPayload, roadLayerPayload, {
    scrapedAt,
    // Served meta must not advertise the raw scraping endpoint; the actual fetch URLs remain the private constants above.
    sources: {
      projects: BMC_PUBLIC_DASHBOARD_URL,
      roadLayer: BMC_PUBLIC_DASHBOARD_URL,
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
        headers: {
          "User-Agent":
            "MumbaiRoadsMonitor/1.0 (civic accountability dashboard; +https://mumbairoadsmonitor.vercel.app)",
        },
        dispatcher: bmcDispatcher,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      } as RequestInit & { dispatcher: Agent });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const text = await readBoundedResponseText(response, label);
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

function validateBmcCertificate(socket: Socket | TLSSocket): Error | null {
  if (!("getPeerCertificate" in socket)) {
    return new Error("BMC certificate pinning failed: TLS peer certificate was not available");
  }

  const certificate = socket.getPeerCertificate();
  const actualFingerprint = certificate.fingerprint256;
  if (!actualFingerprint) {
    return new Error("BMC certificate pinning failed: TLS peer certificate had no SHA-256 fingerprint");
  }

  if (normalizeFingerprint(actualFingerprint) !== normalizeFingerprint(BMC_CERT_SHA256_FINGERPRINT)) {
    return new Error(
      [
        "BMC certificate fingerprint mismatch; the certificate may have rotated and the pin needs updating.",
        `Expected: ${BMC_CERT_SHA256_FINGERPRINT}`,
        `Actual: ${actualFingerprint}`,
        `Update BMC_CERT_SHA256_FINGERPRINT after verifying the new certificate with: ${BMC_CERT_PIN_UPDATE_COMMAND}`,
      ].join(" "),
    );
  }

  return null;
}

function normalizeFingerprint(fingerprint: string): string {
  return fingerprint.replace(/[^a-f0-9]/gi, "").toUpperCase();
}

async function readBoundedResponseText(response: Response, label: string): Promise<string> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
      throw new Error(
        `${label} response content-length ${formatBytes(contentLength)} exceeds ${formatBytes(
          MAX_RESPONSE_BYTES,
        )} limit`,
      );
    }
  }

  if (!response.body) {
    return "";
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`${label} response exceeded ${formatBytes(MAX_RESPONSE_BYTES)} limit`);
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(body);
}

function serializeSnapshot(snapshot: DataSnapshot): SerializedSnapshot {
  const roadsJson = `${JSON.stringify(snapshot.roads)}\n`;
  const projectsJson = `${JSON.stringify(snapshot.projects, null, 2)}\n`;
  const baseNotes = snapshot.meta.validation.notes.filter(
    (note) => !note.startsWith("Output byte sizes:"),
  );
  const sizeNote = `Output byte sizes: roads.geojson=${Buffer.byteLength(
    roadsJson,
  )}, projects.json=${Buffer.byteLength(projectsJson)}.`;
  const meta = {
    ...snapshot.meta,
    validation: {
      ...snapshot.meta.validation,
      notes: [...baseNotes, sizeNote],
    },
  };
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
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
