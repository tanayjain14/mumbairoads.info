import { afterEach, describe, expect, it, vi } from "vitest";
import { DataLoadError, fetchJson, loadDashboardData } from "./load";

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

describe("loadDashboardData", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("resolves with empty tenders and warns when tenders.json is missing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    globalThis.fetch = vi.fn((path) => {
      switch (path) {
        case "/data/projects.json":
          return Promise.resolve(jsonResponse([{ id: "project-1" }]));
        case "/data/roads.geojson":
          return Promise.resolve(jsonResponse({ type: "FeatureCollection", features: [] }));
        case "/data/meta.json":
          return Promise.resolve(jsonResponse({ scrapedAt: "2026-07-04T00:00:00.000Z" }));
        case "/data/tenders.json":
          return Promise.resolve({ ok: false, status: 404 } as Response);
        case "/data/tenders-active.json":
          return Promise.resolve({ ok: false, status: 404 } as Response);
        default:
          throw new Error(`Unexpected fetch path: ${String(path)}`);
      }
    }) as typeof fetch;

    await expect(loadDashboardData()).resolves.toMatchObject({
      projects: [{ id: "project-1" }],
      roads: { type: "FeatureCollection", features: [] },
      meta: { scrapedAt: "2026-07-04T00:00:00.000Z" },
      tenders: [],
      activeTenders: [],
      activeTendersScrapedAt: null,
    });
    expect(warn).toHaveBeenCalledWith(
      "Tender data could not be loaded; continuing without tenders.",
      expect.objectContaining({ name: "DataLoadError", status: 404 }),
    );
    expect(warn).toHaveBeenCalledWith(
      "Active tender data could not be loaded; continuing without open tenders.",
      expect.objectContaining({ name: "DataLoadError", status: 404 }),
    );
  });

  it("preserves activeTendersScrapedAt from tenders-active.json", async () => {
    globalThis.fetch = vi.fn((path) => {
      switch (path) {
        case "/data/projects.json":
          return Promise.resolve(jsonResponse([{ id: "project-1" }]));
        case "/data/roads.geojson":
          return Promise.resolve(jsonResponse({ type: "FeatureCollection", features: [] }));
        case "/data/meta.json":
          return Promise.resolve(jsonResponse({ scrapedAt: "2026-07-04T00:00:00.000Z" }));
        case "/data/tenders.json":
          return Promise.resolve(jsonResponse({ tenders: [] }));
        case "/data/tenders-active.json":
          return Promise.resolve(
            jsonResponse({ scrapedAt: "2026-07-06T07:41:54.298Z", tenders: [{ tenderId: "t-1" }] }),
          );
        default:
          throw new Error(`Unexpected fetch path: ${String(path)}`);
      }
    }) as typeof fetch;

    await expect(loadDashboardData()).resolves.toMatchObject({
      activeTenders: [{ tenderId: "t-1" }],
      activeTendersScrapedAt: "2026-07-06T07:41:54.298Z",
    });
  });

  it("rejects when projects.json is missing", async () => {
    globalThis.fetch = vi.fn((path) => {
      switch (path) {
        case "/data/projects.json":
          return Promise.resolve({ ok: false, status: 404 } as Response);
        case "/data/roads.geojson":
          return Promise.resolve(jsonResponse({ type: "FeatureCollection", features: [] }));
        case "/data/meta.json":
          return Promise.resolve(jsonResponse({ scrapedAt: "2026-07-04T00:00:00.000Z" }));
        case "/data/tenders.json":
          return Promise.resolve(jsonResponse({ tenders: [] }));
        case "/data/tenders-active.json":
          return Promise.resolve(jsonResponse({ tenders: [] }));
        default:
          throw new Error(`Unexpected fetch path: ${String(path)}`);
      }
    }) as typeof fetch;

    await expect(loadDashboardData()).rejects.toMatchObject({
      name: "DataLoadError",
      path: "/data/projects.json",
      status: 404,
    } satisfies Partial<DataLoadError>);
  });

  it("loads project metadata and road geometry concurrently", async () => {
    const pendingPaths: string[] = [];
    globalThis.fetch = vi.fn((path) => {
      pendingPaths.push(String(path));
      return Promise.resolve(
        jsonResponse(
          path === "/data/projects.json"
            ? []
            : path === "/data/roads.geojson"
              ? { type: "FeatureCollection", features: [] }
              : path === "/data/meta.json"
                ? { scrapedAt: "2026-07-04T00:00:00.000Z" }
                : path === "/data/tenders-active.json"
                  ? { scrapedAt: "2026-07-04T00:00:00.000Z", tenders: [] }
                  : { tenders: [] },
        ),
      );
    }) as typeof fetch;

    const load = loadDashboardData();

    expect(pendingPaths).toEqual([
      "/data/projects.json",
      "/data/roads.geojson",
      "/data/meta.json",
      "/data/tenders.json",
      "/data/tenders-active.json",
    ]);
    await expect(load).resolves.toMatchObject({
      projects: [],
      roads: { type: "FeatureCollection", features: [] },
    });
  });
});

function jsonResponse(value: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve(value),
  } as Response;
}
