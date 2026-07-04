export type LonLat = readonly [lng: number, lat: number];
type CoordinateLike = readonly number[];

const EARTH_RADIUS_M = 6_371_008.8;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineDistanceMeters(a: CoordinateLike, b: CoordinateLike): number {
  const lat1 = toRadians(a[1]);
  const lat2 = toRadians(b[1]);
  const deltaLat = lat2 - lat1;
  const deltaLng = toRadians(b[0] - a[0]);

  const sinLat = Math.sin(deltaLat / 2);
  const sinLng = Math.sin(deltaLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function projectNearPoint(point: CoordinateLike, coord: CoordinateLike): { x: number; y: number } {
  const referenceLat = toRadians(point[1]);

  return {
    x: toRadians(coord[0] - point[0]) * Math.cos(referenceLat) * EARTH_RADIUS_M,
    y: toRadians(coord[1] - point[1]) * EARTH_RADIUS_M,
  };
}

/**
 * Distance from a point to a short GeoJSON segment.
 *
 * The segment is projected onto a local equirectangular plane centered at the
 * query point. Around Mumbai this keeps the math fast and is accurate enough
 * for ranking nearby city-road segments over the 3 km near-me search radius.
 */
export function pointToSegmentDistanceMeters(point: CoordinateLike, start: CoordinateLike, end: CoordinateLike): number {
  if (start[0] === end[0] && start[1] === end[1]) {
    return haversineDistanceMeters(point, start);
  }

  const a = projectNearPoint(point, start);
  const b = projectNearPoint(point, end);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const segmentLengthSquared = dx * dx + dy * dy;

  if (segmentLengthSquared === 0) {
    return haversineDistanceMeters(point, start);
  }

  const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / segmentLengthSquared));

  if (t === 0) {
    return haversineDistanceMeters(point, start);
  }

  if (t === 1) {
    return haversineDistanceMeters(point, end);
  }

  const closestX = a.x + t * dx;
  const closestY = a.y + t * dy;

  return Math.hypot(closestX, closestY);
}

export function pointToLineStringDistanceMeters(point: CoordinateLike, coordinates: readonly CoordinateLike[]): number {
  if (coordinates.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  if (coordinates.length === 1) {
    return haversineDistanceMeters(point, coordinates[0]);
  }

  let best = Number.POSITIVE_INFINITY;

  for (let index = 1; index < coordinates.length; index += 1) {
    const distance = pointToSegmentDistanceMeters(point, coordinates[index - 1], coordinates[index]);
    if (distance < best) best = distance;
  }

  return best;
}

export function pointToMultiLineStringDistanceMeters(
  point: CoordinateLike,
  coordinates: readonly (readonly CoordinateLike[])[]
): number {
  let best = Number.POSITIVE_INFINITY;

  for (const line of coordinates) {
    const distance = pointToLineStringDistanceMeters(point, line);
    if (distance < best) best = distance;
  }

  return best;
}

export function isWithinRadiusMeters(
  point: CoordinateLike,
  coordinates: readonly (readonly CoordinateLike[])[],
  radiusMeters: number
): boolean {
  return pointToMultiLineStringDistanceMeters(point, coordinates) <= radiusMeters;
}
