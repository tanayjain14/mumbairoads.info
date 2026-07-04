import { describe, expect, it } from "vitest";
import {
  haversineDistanceMeters,
  inferWardFromNearestRoads,
  isWithinRadiusMeters,
  pointToMultiLineStringDistanceMeters,
  pointToSegmentDistanceMeters,
  type LonLat,
} from "./distance";

const segmentStart: LonLat = [72.85, 18.99];
const segmentEnd: LonLat = [72.85, 19.01];

describe("map distance helpers", () => {
  it("measures perpendicular distance to a straight segment near Mumbai", () => {
    const point: LonLat = [72.851, 19];

    expect(pointToSegmentDistanceMeters(point, segmentStart, segmentEnd)).toBeCloseTo(105.2, 0);
  });

  it("returns near-zero distance when the point is on the segment", () => {
    const point: LonLat = [72.85, 19];

    expect(pointToSegmentDistanceMeters(point, segmentStart, segmentEnd)).toBeLessThan(0.01);
  });

  it("falls back to endpoint distance when the projection is outside the segment", () => {
    const point: LonLat = [72.85, 19.02];
    const endpointDistance = haversineDistanceMeters(point, segmentEnd);

    expect(pointToSegmentDistanceMeters(point, segmentStart, segmentEnd)).toBeCloseTo(endpointDistance, 5);
  });

  it("measures the closest part of a MultiLineString", () => {
    const point: LonLat = [72.851, 19];
    const farLine: LonLat[] = [
      [72.9, 19],
      [72.91, 19],
    ];
    const nearLine: LonLat[] = [segmentStart, segmentEnd];

    expect(pointToMultiLineStringDistanceMeters(point, [farLine, nearLine])).toBeCloseTo(105.2, 0);
  });

  it("supports 3 km radius filtering", () => {
    const point: LonLat = [72.851, 19];
    const nearby: LonLat[][] = [[segmentStart, segmentEnd]];
    const distant: LonLat[][] = [
      [
        [72.9, 19],
        [72.91, 19],
      ],
    ];

    expect(isWithinRadiusMeters(point, nearby, 3_000)).toBe(true);
    expect(isWithinRadiusMeters(point, distant, 3_000)).toBe(false);
  });

  it("infers the majority ward from nearby roads", () => {
    expect(
      inferWardFromNearestRoads([
        { distanceMeters: 25, ward: "K/W" },
        { distanceMeters: 40, ward: "H/E" },
        { distanceMeters: 55, ward: "K/W" },
      ])
    ).toBe("K/W");
  });

  it("falls back to the nearest road ward when the vote ties", () => {
    expect(
      inferWardFromNearestRoads([
        { distanceMeters: 25, ward: "H/E" },
        { distanceMeters: 40, ward: "K/W" },
      ])
    ).toBe("H/E");
  });

  it("returns null when the nearest mapped road is farther than 2 km", () => {
    expect(
      inferWardFromNearestRoads([
        { distanceMeters: 2_001, ward: "K/W" },
        { distanceMeters: 2_100, ward: "K/W" },
      ])
    ).toBeNull();
  });

  it("skips roads with null wards", () => {
    expect(
      inferWardFromNearestRoads([
        { distanceMeters: 10, ward: null },
        { distanceMeters: 25, ward: "K/W" },
        { distanceMeters: 40, ward: "K/W" },
        { distanceMeters: 55, ward: "H/E" },
      ])
    ).toBe("K/W");
  });

  it("returns null when no ward resolves", () => {
    expect(
      inferWardFromNearestRoads([
        { distanceMeters: 10, ward: null },
        { distanceMeters: 25, ward: "" },
      ])
    ).toBeNull();
  });

  it("returns null for empty input", () => {
    expect(inferWardFromNearestRoads([])).toBeNull();
  });
});
