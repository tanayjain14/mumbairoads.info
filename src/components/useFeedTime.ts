import { useEffect, useState } from "react";

/** Check stale feeds and tender deadlines after hydration and while the tab stays open. */
export function useFeedTime() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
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
