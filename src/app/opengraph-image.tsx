import { readFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { STATUS_COLOURS } from "@/components/Map/statusLabels";
import { linkRoadSegments } from "@/lib/data/dashboard";
import { deriveDisruption, istDateOfInstant } from "@/lib/data/derive";
import { loadStaticRoadData, loadStaticRoads } from "@/lib/data/static-load";
import type { DisruptionStatus } from "@/lib/data/types";
import { SITE_NAME } from "@/lib/site";

// Link-preview card for WhatsApp, X and others. Platforms cache it for weeks, so it carries no counts or dates.
// The message sits in the centre, clear of square crops and of the title X prints over the bottom.
export const alt = "Mumbai Roads Monitor: track roadwork reported by BMC. Coloured lines on a map of Mumbai show project status.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CENTRE = { lat: 19.085, lng: 72.872 };
const PX_PER_LAT = 3700;
const PX_PER_LNG = PX_PER_LAT * Math.cos((CENTRE.lat * Math.PI) / 180);

/** Drawn in this order, so late work stays on top. */
const LINE_WIDTHS: [status: DisruptionStatus, width: number][] = [
  ["completed", 2.5],
  ["on_hold", 5],
  ["awaiting_closeout", 5],
  ["active", 5],
  ["neglected", 7],
  ["overdue", 8],
];

const PLACES = [
  { name: "Malad", lat: 19.158, lng: 72.838, left: 236, top: 62 },
  { name: "Andheri W", lat: 19.127, lng: 72.833, left: 170, top: 168 },
  { name: "Bandra W", lat: 19.053, lng: 72.829, left: 190, top: 452 },
  { name: "Dadar W", lat: 19.018, lng: 72.844, left: 250, top: 548 },
  { name: "Bhandup", lat: 19.146, lng: 72.932, left: 985, top: 96 },
  { name: "Powai", lat: 19.118, lng: 72.906, left: 985, top: 176 },
  { name: "Chembur", lat: 19.047, lng: 72.915, left: 985, top: 452 },
];

const x = (lng: number) => size.width / 2 + (lng - CENTRE.lng) * PX_PER_LNG;
const y = (lat: number) => size.height / 2 - (lat - CENTRE.lat) * PX_PER_LAT;

function mapImage(): string {
  const { projects, meta } = loadStaticRoadData();
  const today = istDateOfInstant(meta.scrapedAt);
  const listed = new Map(projects.filter((p) => p.status !== "Deleted").map((p) => [p.id, p]));
  const paths = new Map<DisruptionStatus, string>();

  for (const { project, coordinates } of linkRoadSegments(loadStaticRoads(), listed)) {
    if (!project) continue;
    const status = deriveDisruption(project, today);
    const lines = coordinates.map((line) => `M${line.map(([lng, lat]) => `${x(lng).toFixed(1)} ${y(lat).toFixed(1)}`).join("L")}`);
    paths.set(status, (paths.get(status) ?? "") + lines.join(""));
  }

  const all = [...paths.values()].join("");
  const strokes = LINE_WIDTHS.map(
    ([status, width]) =>
      `<path d="${paths.get(status) ?? ""}" stroke="${STATUS_COLOURS[status].light}" stroke-width="${width}"/>`,
  );
  const leaders = PLACES.map(({ lat, lng, left, top }) => `M${left + 55} ${top + 20}L${x(lng).toFixed(1)} ${y(lat).toFixed(1)}`);
  // The same lines, drawn wide, stand in for the land under them.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${all}" stroke="#dcdce2" stroke-width="66"/><path d="${all}" stroke="#ffffff" stroke-width="63"/>
    ${strokes.join("")}<path d="${leaders.join("")}" stroke="#8c8c92" stroke-width="1.5"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const font = (weight: 500 | 600) => ({
  name: "Instrument Sans",
  data: readFileSync(path.join(process.cwd(), "src", "fonts", `instrument-sans-${weight}.woff`)),
  weight,
});

const card = { display: "flex", border: "2px solid #e2e2e7", background: "#ffffff" } as const;

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f4f4f6",
          color: "#0f0f10",
          fontFamily: "Instrument Sans",
          fontWeight: 500,
        }}
      >
        <img src={mapImage()} alt="" width={size.width} height={size.height} style={{ position: "absolute", inset: 0 }} />
        {PLACES.map(({ name, left, top }) => (
          <div
            key={name}
            style={{ ...card, position: "absolute", left, top, borderRadius: 12, padding: "7px 14px", fontSize: 22 }}
          >
            {name}
          </div>
        ))}
        <div style={{ ...card, flexDirection: "column", alignItems: "center", borderRadius: 32, padding: "30px 34px 28px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <svg width="54" height="54" viewBox="0 0 28 28" fill="none">
              <rect width="28" height="28" rx="7" fill="#0f0f10" />
              <path d="M6 22 11 6M22 22 17 6M14 7v3m0 3v4" stroke="#ffffff" strokeWidth="1.8" />
            </svg>
            <div style={{ marginLeft: 16, fontSize: 45, fontWeight: 600, letterSpacing: -1.3, lineHeight: 1.1 }}>{SITE_NAME}</div>
          </div>
          {/* The renderer leaves the kerning of "Tr" as extra space after the word, so the gap is set by hand. */}
          <div style={{ display: "flex", marginTop: 14, fontSize: 29, color: "#404044" }}>
            Track<span style={{ marginLeft: 4 }}>roadwork reported by BMC</span>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [font(500), font(600)] },
  );
}
