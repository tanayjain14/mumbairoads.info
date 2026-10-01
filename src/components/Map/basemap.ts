export type BasemapTheme = "dark" | "light";

export interface Basemap {
  url: string;
  attribution: string;
  /** Applied to the tile layer container; OSM tiles are desaturated so status colours stay legible. */
  className?: string;
}

const OSM_COPYRIGHT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * CARTO's dark/light basemaps need a key since September 2026 (decisions.md D-4). Without one the
 * map falls back to OpenStreetMap's own tiles, filtered to match the theme, instead of showing
 * CARTO's "API key required" watermark.
 */
export function basemapFor(theme: BasemapTheme, cartoKey = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY): Basemap {
  if (cartoKey) {
    const style = theme === "dark" ? "dark_all" : "light_all";
    return {
      url: `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoKey)}`,
      attribution: `${OSM_COPYRIGHT} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
    };
  }

  return {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: OSM_COPYRIGHT,
    className: `osm-basemap osm-basemap-${theme}`,
  };
}
