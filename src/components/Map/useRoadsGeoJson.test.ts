import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTOMATIC_RETRY_DELAY_MS, useRoadsGeoJson } from "./useRoadsGeoJson";

const roads = { type: "FeatureCollection", features: [] };
const originalFetch = globalThis.fetch;

function ok() {
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(roads) } as Response);
}

function unavailable() {
  return Promise.resolve({ ok: false, status: 503 } as Response);
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.useRealTimers();
});

describe("useRoadsGeoJson", () => {
  it("retries a transient failure once before reporting success", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    globalThis.fetch = vi.fn().mockImplementationOnce(unavailable).mockImplementation(ok) as typeof fetch;

    const { result } = renderHook(() => useRoadsGeoJson("/data/roads.geojson?v=1"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOMATIC_RETRY_DELAY_MS);
    });

    await waitFor(() => expect(result.current[0]).toEqual({ status: "ready", roads }));
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("reports an error after the automatic retry fails, then recovers when back online", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    globalThis.fetch = vi.fn(unavailable) as typeof fetch;

    const { result } = renderHook(() => useRoadsGeoJson("/data/roads.geojson?v=1"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOMATIC_RETRY_DELAY_MS);
    });
    await waitFor(() => expect(result.current[0].status).toBe("error"));

    globalThis.fetch = vi.fn(ok) as typeof fetch;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => expect(result.current[0]).toEqual({ status: "ready", roads }));
  });

  it("aborts the in-flight request on unmount", () => {
    let signal: AbortSignal | undefined;
    globalThis.fetch = vi.fn((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    }) as typeof fetch;

    const { unmount } = renderHook(() => useRoadsGeoJson("/data/roads.geojson?v=1"));
    unmount();

    expect(signal?.aborted).toBe(true);
  });
});
