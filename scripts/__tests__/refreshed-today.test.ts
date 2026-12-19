import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { refreshedToday } from "../refreshed-today.mjs";

describe("refreshedToday", () => {
  const now = Date.parse("2026-10-02T08:00:00.000Z"); // 13:30 IST on 2 Oct

  it("is true for a snapshot scraped earlier the same IST day", () => {
    expect(refreshedToday("2026-10-02T02:45:00.000Z", now)).toBe(true);
    expect(refreshedToday("2026-10-01T18:30:00.000Z", now)).toBe(true); // 00:00 IST, 2 Oct
  });

  it("is false for yesterday's IST snapshot even within 24 hours", () => {
    expect(refreshedToday("2026-10-01T18:29:00.000Z", now)).toBe(false); // 23:59 IST, 1 Oct
  });

  it("is false for a future, missing or malformed timestamp", () => {
    expect(refreshedToday("2026-10-02T11:00:00.000Z", now)).toBe(false);
    expect(refreshedToday("not a date", now)).toBe(false);
    expect(refreshedToday(undefined as unknown as string, now)).toBe(false);
  });
});

it("outputs independent fallback decisions when only roads or only tenders refreshed", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "refresh-guard-"));
  const data = path.join(cwd, "public/data");
  const guard = () => execFileSync(process.execPath, [path.resolve("scripts/refreshed-today.mjs")], {
    cwd, encoding: "utf8",
  }).trim().split("\n");
  const roads = path.join(data, "meta.json");
  const tenders = path.join(data, "tenders-active.json");
  const today = new Date().toISOString();
  const past = "2020-11-28T03:33:30.915Z";
  try {
    mkdirSync(data, { recursive: true });
    writeFileSync(roads, JSON.stringify({ scrapedAt: today }));
    writeFileSync(tenders, JSON.stringify({ scrapedAt: past, tenders: [] }));
    expect(guard()).toEqual(["bmc-today=true", "tenders-today=false"]);
    rmSync(tenders);
    expect(guard()).toEqual(["bmc-today=true", "tenders-today=false"]);
    writeFileSync(tenders, JSON.stringify({ scrapedAt: today }));
    expect(guard()).toEqual(["bmc-today=true", "tenders-today=false"]);
    writeFileSync(tenders, JSON.stringify({ scrapedAt: today, tenders: [] }));
    expect(guard()).toEqual(["bmc-today=true", "tenders-today=true"]);
    writeFileSync(roads, JSON.stringify({ scrapedAt: past }));
    expect(guard()).toEqual(["bmc-today=false", "tenders-today=true"]);
    writeFileSync(tenders, "{");
    expect(guard()).toEqual(["bmc-today=false", "tenders-today=false"]);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
