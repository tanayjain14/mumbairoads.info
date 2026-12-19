// @vitest-environment node
import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

const counts = { projects: 2284, features: 2024, matchedFeatures: 2023, unmatchedFeatures: 1 };

function check(ageHours: number, roadCounts = counts) {
  const scrapedAt = new Date(Date.now() - ageHours * 3_600_000).toISOString();
  const url = `data:application/json,${encodeURIComponent(JSON.stringify({ scrapedAt, counts: roadCounts }))}`;
  return spawnSync(process.execPath, ["scripts/check-data-freshness.mjs", url], { encoding: "utf8" });
}

it("requires a consistent road snapshot even when the response has a recent timestamp", () => {
  expect(check(35).status).toBe(0);
  const incomplete = check(1, { ...counts, matchedFeatures: 2022 });
  expect(incomplete.status).toBe(1);
  expect(incomplete.stderr).toContain("consistent road counts");
});

it("fails the monitor for snapshots older than 36 hours or dated in the future", () => {
  expect(check(37).status).toBe(1);
  expect(check(-1).status).toBe(1);
});
