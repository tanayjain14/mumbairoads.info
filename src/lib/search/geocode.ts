export interface PlaceResult {
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  extent?: PhotonExtent;
}

export interface PlaceTarget {
  lat: number;
  lng: number;
  label: string;
  extent?: PhotonExtent;
}

export type PhotonExtent = [minLng: number, maxLat: number, maxLng: number, minLat: number];
export type LeafletBoundsTuple = [[southLat: number, westLng: number], [northLat: number, eastLng: number]];

const PHOTON_ENDPOINT = "https://photon.komoot.io/api";
const MUMBAI_BBOX = "72.75,18.85,73.05,19.35";
const REQUEST_TIMEOUT_MS = 6_000;
const CACHE_LIMIT = 50;

const cache = new Map<string, PlaceResult[]>();

interface PhotonFeature {
  type?: string;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
  properties?: {
    osm_type?: string | number;
    osm_id?: string | number;
    name?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    extent?: unknown;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

export async function geocodeMumbai(
  query: string,
  opts: { signal?: AbortSignal } = {}
): Promise<PlaceResult[]> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return [];

  const cacheKey = trimmedQuery.toLowerCase();
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const url = new URL(PHOTON_ENDPOINT);
  url.searchParams.set("q", trimmedQuery);
  url.searchParams.set("limit", "5");
  url.searchParams.set("lang", "en");
  url.searchParams.set("bbox", MUMBAI_BBOX);

  const controller = new AbortController();
  const abortFromCaller = () => {
    controller.abort(opts.signal?.reason ?? new DOMException("Aborted", "AbortError"));
  };

  if (opts.signal?.aborted) {
    abortFromCaller();
  } else {
    opts.signal?.addEventListener("abort", abortFromCaller, { once: true });
  }

  const timeoutId = setTimeout(() => {
    controller.abort(new DOMException("Geocode request timed out", "TimeoutError"));
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Photon geocoding failed with ${response.status}`);
    }

    const data = (await response.json()) as PhotonResponse;
    const results = mapPhotonResponse(data);
    remember(cacheKey, results);
    return results;
  } finally {
    clearTimeout(timeoutId);
    opts.signal?.removeEventListener("abort", abortFromCaller);
  }
}

export function photonExtentToLeafletBounds(extent: PhotonExtent): LeafletBoundsTuple {
  const [minLng, maxLat, maxLng, minLat] = extent;
  return [
    [minLat, minLng],
    [maxLat, maxLng],
  ];
}

function mapPhotonResponse(data: PhotonResponse): PlaceResult[] {
  const results: PlaceResult[] = [];
  const seen = new Set<string>();

  for (const feature of data.features ?? []) {
    const properties = feature.properties;
    const name = properties?.name?.trim();
    if (!name) continue;

    const coordinates = feature.geometry?.coordinates;
    if (!isLngLat(coordinates)) continue;

    const dedupeKey = getDedupeKey(feature, coordinates, name);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const extent = parsePhotonExtent(properties?.extent);
    const [lng, lat] = coordinates;

    results.push({
      name,
      subtitle: placeSubtitle(name, properties),
      lat,
      lng,
      ...(extent ? { extent } : {}),
    });
  }

  return results;
}

function placeSubtitle(name: string, properties: PhotonFeature["properties"]): string {
  const normalizedName = normalizePlacePart(name);
  const seen = new Set<string>([normalizedName]);
  const parts: string[] = [];

  for (const value of [properties?.street, properties?.locality, properties?.district, properties?.city]) {
    const part = value?.trim();
    if (!part) continue;

    const normalizedPart = normalizePlacePart(part);
    if (!normalizedPart || seen.has(normalizedPart)) continue;

    seen.add(normalizedPart);
    parts.push(part);
  }

  return parts.join(", ");
}

function normalizePlacePart(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function getDedupeKey(feature: PhotonFeature, coordinates: [number, number], name: string): string {
  const osmType = feature.properties?.osm_type;
  const osmId = feature.properties?.osm_id;
  if (osmType != null && osmId != null) {
    return `${osmType}:${osmId}`;
  }

  return `${name}:${coordinates[0]}:${coordinates[1]}`;
}

function isLngLat(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number" &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function parsePhotonExtent(value: unknown): PhotonExtent | undefined {
  if (
    !Array.isArray(value) ||
    value.length !== 4 ||
    !value.every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate))
  ) {
    return undefined;
  }

  return value as PhotonExtent;
}

function remember(key: string, results: PlaceResult[]) {
  cache.set(key, results);

  if (cache.size <= CACHE_LIMIT) return;

  const oldestKey = cache.keys().next().value as string | undefined;
  if (oldestKey) {
    cache.delete(oldestKey);
  }
}
