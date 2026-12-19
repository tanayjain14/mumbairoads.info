import { useLayoutEffect, useState } from "react";

/** Keep server and hydration output identical, then check before the newly opened tab paints. */
export function useFeedTime() {
  const [now, setNow] = useState<number | null>(null);
  useLayoutEffect(() => {
    const sync = () => setNow(Date.now());
    sync();
    const timer = window.setInterval(sync, 60_000);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, []);
  return now;
}

export function isTimestampStale(timestamp: string | null | undefined, now: number): boolean {
  if (!timestamp) return true;
  const age = now - Date.parse(timestamp);
  return !Number.isFinite(age) || age < 0 || age > 36 * 60 * 60 * 1000;
}
