import { afterEach, describe, expect, it, vi } from "vitest";
import { geocodeMumbai, photonExtentToLeafletBounds } from "./geocode";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("geocodeMumbai", () => {
  it("requests Photon with Mumbai bounds, limit, and English language", async () => {
    const fetchMock = mockFetchOk({ features: [] });

    await geocodeMumbai("Bandra test url");

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe("https://photon.komoot.io/api");
    expect(url.searchParams.get("q")).toBe("Bandra test url");
    expect(url.searchParams.get("limit")).toBe("5");
    expect(url.searchParams.get("lang")).toBe("en");
    expect(url.searchParams.get("bbox")).toBe("72.75,18.85,73.05,19.35");
  });

  it("maps Photon features, skips nameless rows, dedupes OSM ids, and preserves extent", async () => {
    mockFetchOk({
      features: [
        {
          geometry: { type: "Point", coordinates: [72.83, 19.05] },
          properties: {
            osm_type: "N",
            osm_id: 100,
            name: "Bandra West",
            street: "Bandra West",
            locality: "Bandra",
            district: "Mumbai Suburban",
            city: "Mumbai",
            extent: [72.81, 19.08, 72.85, 19.03],
          },
        },
        {
          geometry: { type: "Point", coordinates: [72.83, 19.05] },
          properties: { osm_type: "N", osm_id: 100, name: "Bandra West duplicate" },
        },
        {
          geometry: { type: "Point", coordinates: [72.9, 19.1] },
          properties: { osm_type: "W", osm_id: 200 },
        },
      ],
    });

    const results = await geocodeMumbai("Bandra test mapping");

    expect(results).toEqual([
      {
        name: "Bandra West",
        subtitle: "Bandra, Mumbai Suburban, Mumbai",
        lat: 19.05,
        lng: 72.83,
        extent: [72.81, 19.08, 72.85, 19.03],
      },
    ]);
    expect(photonExtentToLeafletBounds(results[0].extent!)).toEqual([
      [19.03, 72.81],
      [19.08, 72.85],
    ]);
  });

  it("throws on non-OK responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      })
    );

    await expect(geocodeMumbai("non ok unique")).rejects.toThrow("Photon geocoding failed with 503");
  });

  it("propagates caller aborts", async () => {
    const abortError = new DOMException("Aborted", "AbortError");
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        const signal = init?.signal as AbortSignal;
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason ?? abortError), { once: true });
        });
      })
    );

    const controller = new AbortController();
    const promise = geocodeMumbai("abort unique", { signal: controller.signal });
    controller.abort(abortError);

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
  });
});

function mockFetchOk(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: vi.fn().mockResolvedValue(body),
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
