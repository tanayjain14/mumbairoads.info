import { afterEach, describe, expect, it, vi } from "vitest";
import { DataLoadError, fetchJson } from "./load";

const originalFetch = globalThis.fetch;

describe("fetchJson", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns parsed JSON", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    } as Response);

    await expect(fetchJson<{ ok: boolean }>("/data/test.json")).resolves.toEqual({ ok: true });
  });

  it("throws DataLoadError for HTTP failures", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    } as Response);

    await expect(fetchJson("/data/missing.json")).rejects.toMatchObject({
      name: "DataLoadError",
      path: "/data/missing.json",
      status: 404,
    } satisfies Partial<DataLoadError>);
  });

  it("throws DataLoadError for network failures", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("offline"));

    await expect(fetchJson("/data/projects.json")).rejects.toMatchObject({
      name: "DataLoadError",
      path: "/data/projects.json",
    } satisfies Partial<DataLoadError>);
  });
});
