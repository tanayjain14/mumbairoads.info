import { createHash, timingSafeEqual } from "node:crypto";

/** Compares fixed-length digests so neither the token's contents nor its length leak through timing. */
export function hasValidBearerToken(authorization: string | null, configuredToken: string): boolean {
  const actual = createHash("sha256").update(authorization ?? "").digest();
  const expected = createHash("sha256").update(`Bearer ${configuredToken}`).digest();
  return timingSafeEqual(actual, expected);
}
