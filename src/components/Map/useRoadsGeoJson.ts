"use client";

import { useCallback, useEffect, useState } from "react";
import { loadRoadsGeoJson } from "@/lib/data/load";
import type { RoadsGeoJson } from "@/lib/data/types";

export type RoadsGeoJsonState =
  | { status: "loading" }
  | { status: "ready"; roads: RoadsGeoJson }
  | { status: "error"; message: string };

export const AUTOMATIC_RETRY_DELAY_MS = 1_500;

/**
 * Loads road geometry with one automatic retry for transient failures, a manual retry, and
 * another attempt when the browser comes back online after an error.
 */
export function useRoadsGeoJson(url: string): [RoadsGeoJsonState, () => void] {
  const [state, setState] = useState<RoadsGeoJsonState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setState((current) => (current.status === "loading" ? current : { status: "loading" }));

    loadWithOneRetry(url, controller.signal)
      .then((roads) => {
        if (!controller.signal.aborted) setState({ status: "ready", roads });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });

    return () => controller.abort();
  }, [url, attempt]);

  const isError = state.status === "error";
  useEffect(() => {
    if (!isError) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [isError, retry]);

  return [state, retry];
}

async function loadWithOneRetry(url: string, signal: AbortSignal): Promise<RoadsGeoJson> {
  try {
    return await loadRoadsGeoJson(url, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    await delay(AUTOMATIC_RETRY_DELAY_MS, signal);
    return loadRoadsGeoJson(url, { signal });
  }
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}
