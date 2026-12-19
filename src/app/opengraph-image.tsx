import { ImageResponse } from "next/og";
import { computeStats } from "@/lib/data/aggregate";
import { istDateOfInstant } from "@/lib/data/derive";
import { loadStaticRoadData } from "@/lib/data/static-load";
import { formatDateIST, formatDisruptedKm } from "@/lib/format";
import { SITE_NAME } from "@/lib/site";

// Link-preview card for WhatsApp, X, and others; rebuilt with every daily data deploy.
export const alt = "Mumbai Roads Monitor: BMC road works past their deadline, from BMC's own data";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const { projects, meta } = loadStaticRoadData();
  const stats = computeStats(projects, istDateOfInstant(meta.scrapedAt));
  const contractors = new Set(
    projects.filter((project) => project.status !== "Deleted").map((project) => project.contractor)
  ).size;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "#17120f",
          color: "#f4ecdf",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: 6, color: "#df78a5" }}>
          {SITE_NAME.toUpperCase()}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 800, lineHeight: 1, color: "#ff5347" }}>
            {stats.overdue_count.toLocaleString("en-IN")} roads overdue
          </div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 40, lineHeight: 1.3, color: "#f4ecdf" }}>
            BMC road works past BMC&apos;s own deadline, with no completion on record.{" "}
            Listed active and overdue length: {formatDisruptedKm(stats)}. {contractors} contractors.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#968774" }}>
          <span>From BMC&apos;s public dashboard, refreshed daily</span>
          <span>as of {formatDateIST(meta.scrapedAt)}</span>
        </div>
      </div>
    ),
    size
  );
}
