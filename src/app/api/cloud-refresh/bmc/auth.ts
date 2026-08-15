import { timingSafeEqual } from "node:crypto";

export function hasValidBearerToken(authorization: string | null, configuredToken: string): boolean {
  const actual = Buffer.from(authorization ?? "");
  const expected = Buffer.from(`Bearer ${configuredToken}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
