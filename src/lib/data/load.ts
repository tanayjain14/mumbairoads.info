import type { ActiveTender, ActiveTendersFile, Meta, Project, RoadsGeoJson, Tender, TendersFile } from "./types";

export class DataLoadError extends Error {
  constructor(
    readonly path: string,
    message: string,
    readonly status?: number,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "DataLoadError";
  }
}

export async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(path, init);
  } catch (cause) {
    if (isAbortError(cause)) throw cause;
    throw new DataLoadError(path, `Network error while loading ${path}`, undefined, { cause });
  }

  if (!response.ok) {
    throw new DataLoadError(path, `Failed to load ${path}: HTTP ${response.status}`, response.status);
  }

  try {
    return (await response.json()) as T;
  } catch (cause) {
    throw new DataLoadError(path, `Invalid JSON in ${path}`, response.status, { cause });
  }
}

export async function loadDashboardData(init?: RequestInit): Promise<{
  projects: Project[];
  roads: RoadsGeoJson;
  meta: Meta;
  tenders: Tender[];
  activeTenders: ActiveTender[];
  activeTendersScrapedAt: string | null;
}> {
  const [projects, roads, meta, tenders, activeTendersResult] = await Promise.all([
    fetchJson<Project[]>("/data/projects.json", init),
    loadRoadsGeoJson(init),
    fetchJson<Meta>("/data/meta.json", init),
    loadOptionalTenders(init),
    loadOptionalActiveTenders(init),
  ]);

  return {
    projects,
    roads,
    meta,
    tenders,
    activeTenders: activeTendersResult.tenders,
    activeTendersScrapedAt: activeTendersResult.scrapedAt,
  };
}

export function loadRoadsGeoJson(init?: RequestInit): Promise<RoadsGeoJson> {
  return fetchJson<RoadsGeoJson>("/data/roads.geojson", init);
}

function isAbortError(cause: unknown): cause is DOMException {
  return cause instanceof Error && cause.name === "AbortError";
}

async function loadOptionalTenders(init?: RequestInit): Promise<Tender[]> {
  try {
    const tendersFile = await fetchJson<TendersFile>("/data/tenders.json", init);
    return tendersFile.tenders;
  } catch (cause) {
    if (isAbortError(cause)) throw cause;
    if (cause instanceof DataLoadError && cause.status === 404) return [];

    console.warn("Tender data could not be loaded; continuing without tenders.", cause);
    return [];
  }
}

async function loadOptionalActiveTenders(
  init?: RequestInit
): Promise<{ tenders: ActiveTender[]; scrapedAt: string | null }> {
  try {
    const tendersFile = await fetchJson<ActiveTendersFile>("/data/tenders-active.json", init);
    return { tenders: tendersFile.tenders, scrapedAt: tendersFile.scrapedAt };
  } catch (cause) {
    if (isAbortError(cause)) throw cause;

    console.warn("Active tender data could not be loaded; continuing without open tenders.", cause);
    return { tenders: [], scrapedAt: null };
  }
}
