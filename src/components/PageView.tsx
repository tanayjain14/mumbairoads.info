"use client";

import { inject, pageview } from "@vercel/analytics";
import { useEffect } from "react";
import { SITE_URL } from "@/lib/site";

/** Only pass a published page path or a road ID resolved against the snapshot. */
export default function PageView({ path }: { path: string }) {
  useEffect(() => {
    if (window.location.origin !== SITE_URL) return;
    // Vercel adds document.referrer separately, outside beforeSend. Don't forward deep links.
    if (document.referrer && document.referrer !== `${new URL(document.referrer).origin}/`) return;

    function send() {
      inject({
        framework: "next",
        disableAutoTrack: true,
        beforeSend: ({ type }) => type === "pageview" ? { type, url: SITE_URL + path } : null,
      }, process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG);
      pageview({ path, route: path });
    }

    if (document.readyState === "complete") send();
    else window.addEventListener("load", send, { once: true });
    return () => window.removeEventListener("load", send);
  }, [path]);

  return null;
}
