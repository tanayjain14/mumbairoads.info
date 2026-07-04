import { describe, expect, it } from "vitest";
import { buildWardSlugMap, slugToWard, wardToSlug } from "./ward-slug";

const realWardCodes = ["K/W", "A", "R/C", "P/N"];

describe("wardToSlug", () => {
  it("slugifies real BMC ward codes", () => {
    expect(wardToSlug("K/W")).toBe("k-w");
    expect(wardToSlug("A")).toBe("a");
    expect(wardToSlug("R/C")).toBe("r-c");
    expect(wardToSlug("P/N")).toBe("p-n");
  });
});

describe("slugToWard", () => {
  it("inverts slugs using the actual ward list", () => {
    for (const ward of realWardCodes) {
      expect(slugToWard(wardToSlug(ward), realWardCodes)).toBe(ward);
    }
  });

  it("returns null for unknown slugs", () => {
    expect(slugToWard("unknown", realWardCodes)).toBeNull();
  });

  it("throws when two distinct wards collide on one slug", () => {
    expect(() => buildWardSlugMap(["A/B", "A B"])).toThrow("Ward slug collision");
  });
});
