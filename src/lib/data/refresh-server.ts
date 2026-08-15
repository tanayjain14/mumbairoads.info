import {
  buildDataSnapshot,
  PROJECTS_SOURCE_URL,
  ROAD_LAYER_SOURCE_URL,
  type DataSnapshot,
} from "./pipeline";
import { assertValidSnapshot } from "./validation";

const SOURCE_FETCH_TIMEOUT_MS = 270_000;
const PROXY_FETCH_ATTEMPTS = 2;
const PROXY_FETCH_TIMEOUT_MS = 300_000;
const MAX_SOURCE_RESPONSE_BYTES = 64 * 1024 * 1024;
const MAX_PROXY_RESPONSE_BYTES = 8 * 1024 * 1024;
const BMC_PUBLIC_DASHBOARD_URL = "https://roads.mcgm.gov.in/publicdashboard/";

export const DATA_OUTPUT_FILES = {
  roads: "roads.geojson",
  projects: "projects.json",
  meta: "meta.json",
} as const;

export interface SerializedSnapshot {
  files: Record<(typeof DATA_OUTPUT_FILES)[keyof typeof DATA_OUTPUT_FILES], string>;
  sizes: {
    roads: number;
    projects: number;
    meta: number;
  };
  meta: DataSnapshot["meta"];
}

export async function fetchBmcDataSnapshot(): Promise<DataSnapshot> {
  const scrapedAt = new Date().toISOString();
  const [projectsPayload, roadLayerPayload] = await Promise.all([
    fetchBmcJson(PROJECTS_SOURCE_URL, "projects"),
    fetchBmcJson(ROAD_LAYER_SOURCE_URL, "road layer"),
  ]);

  const snapshot = buildDataSnapshot(projectsPayload, roadLayerPayload, {
    scrapedAt,
    // Served meta must not advertise the raw scraping endpoint.
    sources: {
      projects: BMC_PUBLIC_DASHBOARD_URL,
      roadLayer: BMC_PUBLIC_DASHBOARD_URL,
    },
  });

  assertValidSnapshot(snapshot);
  return snapshot;
}

export async function fetchCloudDataSnapshot(url: string, token: string): Promise<DataSnapshot> {
  if (!url) {
    throw new Error("BMC_REFRESH_PROXY_URL is required for a cloud-proxied refresh");
  }
  if (!token) {
    throw new Error("BMC_REFRESH_PROXY_TOKEN is required for a cloud-proxied refresh");
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= PROXY_FETCH_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "MumbaiRoadsMonitor-GitHubActions/1.0",
        },
        signal: AbortSignal.timeout(PROXY_FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`Cloud refresh proxy returned HTTP ${response.status} ${response.statusText}`);
      }

      const body = await readBoundedResponseText(response, "cloud refresh proxy", MAX_PROXY_RESPONSE_BYTES);
      const snapshot = JSON.parse(body) as DataSnapshot;
      assertValidSnapshot(snapshot);
      return snapshot;
    } catch (error) {
      lastError = error;
      if (attempt < PROXY_FETCH_ATTEMPTS) {
        console.warn(`Cloud refresh attempt ${attempt} failed: ${errorMessage(error)}; retrying`);
      }
    }
  }

  throw new Error(
    `Cloud refresh proxy failed after ${PROXY_FETCH_ATTEMPTS} attempts: ${errorMessage(lastError)}`,
  );
}

export function serializeDataSnapshot(snapshot: DataSnapshot): SerializedSnapshot {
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
      [DATA_OUTPUT_FILES.roads]: roadsJson,
      [DATA_OUTPUT_FILES.projects]: projectsJson,
      [DATA_OUTPUT_FILES.meta]: metaJson,
    },
    sizes: {
      roads: Buffer.byteLength(roadsJson),
      projects: Buffer.byteLength(projectsJson),
      meta: Buffer.byteLength(metaJson),
    },
    meta,
  };
}

async function fetchBmcJson(url: string, label: string): Promise<unknown> {
  console.log(`Fetching ${label}`);
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "MumbaiRoadsMonitor/1.0 (civic accountability dashboard; +https://mumbairoadsmonitor.vercel.app)",
    },
    signal: AbortSignal.timeout(SOURCE_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${label}: HTTP ${response.status} ${response.statusText}`);
  }

  const body = await readBoundedResponseText(response, label, MAX_SOURCE_RESPONSE_BYTES);
  return JSON.parse(body) as unknown;
}

async function readBoundedResponseText(
  response: Response,
  label: string,
  maxResponseBytes: number,
): Promise<string> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxResponseBytes) {
      throw new Error(
        `${label} response content-length ${formatBytes(contentLength)} exceeds ${formatBytes(
          maxResponseBytes,
        )} limit`,
      );
    }
  }

  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxResponseBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`${label} response exceeded ${formatBytes(maxResponseBytes)} limit`);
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

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.cause ? `${error.message}: ${errorMessage(error.cause)}` : error.message;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
