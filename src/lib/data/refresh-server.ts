import {
  buildDataSnapshot,
  PROJECTS_SOURCE_URL,
  ROAD_LAYER_SOURCE_URL,
  type DataSnapshot,
} from "./pipeline";
import { SITE_URL } from "../site";
import { assertCurrentScrape, isTransientFailure, readBoundedResponseText } from "./refresh-http.mjs";
import { assertValidSnapshot } from "./validation";

const SOURCE_FETCH_TIMEOUT_MS = 270_000;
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
}

export async function fetchBmcDataSnapshot(): Promise<DataSnapshot> {
  const scrapedAt = new Date().toISOString();
  // Both inputs form one snapshot. Stop the sibling request when either fails.
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(SOURCE_FETCH_TIMEOUT_MS)]);
  const [projectsPayload, roadLayerPayload] = await Promise.all([
    fetchJson(PROJECTS_SOURCE_URL, "projects", signal),
    fetchJson(ROAD_LAYER_SOURCE_URL, "road layer", signal),
  ]).finally(() => controller.abort());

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
  if (url !== `${SITE_URL}/api/cloud-refresh/bmc`) {
    throw new Error("BMC_REFRESH_PROXY_URL must be the production BMC refresh endpoint");
  }
  if (!token) {
    throw new Error("BMC_REFRESH_PROXY_TOKEN is required for a cloud-proxied refresh");
  }

  const started = Date.now();
  const snapshot = await fetchJson(url, "cloud refresh proxy", undefined, token) as DataSnapshot;
  assertCurrentScrape(snapshot.meta.scrapedAt, started);
  assertValidSnapshot(snapshot);
  return snapshot;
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
  };
}

async function fetchJson(url: string, label: string, signal?: AbortSignal, token?: string): Promise<unknown> {
  console.log(`Fetching ${label}`);
  const headers: HeadersInit = token
    ? { Authorization: `Bearer ${token}`, "User-Agent": "MumbaiRoadsMonitor-GitHubActions/1.0" }
    : { "User-Agent": `MumbaiRoadsMonitor/1.0 (Mumbai road works dashboard; +${SITE_URL})` };
  const limit = token ? MAX_PROXY_RESPONSE_BYTES : MAX_SOURCE_RESPONSE_BYTES;
  for (let attempt = 1; ; attempt++) {
    let response: Response | undefined;
    try {
      response = await fetch(url, {
        headers,
        redirect: "manual",
        cache: "no-store",
        signal: signal ?? AbortSignal.timeout(PROXY_FETCH_TIMEOUT_MS),
      });
      return JSON.parse(await readBoundedResponseText(response, label, limit));
    } catch (error) {
      if (attempt > 1 || signal?.aborted || !isTransientFailure(response, error)) throw error;
      console.warn(`Fetching ${label} failed; retrying once`);
    }
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
