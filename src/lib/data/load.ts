import type { RoadsGeoJson } from "./types";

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

/** Road geometry is the dashboard's one client-side fetch; projects and meta ship in the page. */
export async function loadRoadsGeoJson(url: string, init?: RequestInit): Promise<RoadsGeoJson> {
  const roads = await fetchJson<RoadsGeoJson>(url, init);
  if (roads?.type !== "FeatureCollection" || !Array.isArray(roads.features)) {
    throw new DataLoadError(url, `Unexpected road geometry format in ${url}`);
  }

  return roads;
}

function isAbortError(cause: unknown): cause is DOMException {
  return cause instanceof Error && cause.name === "AbortError";
}
