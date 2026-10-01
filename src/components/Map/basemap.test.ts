import { describe, expect, it } from "vitest";
import { basemapFor } from "./basemap";

describe("basemapFor", () => {
  it("uses CARTO's themed basemap with the key when one is configured", () => {
    expect(basemapFor("dark", "k&1")).toEqual({
      url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=k%261",
      attribution: expect.stringContaining("CARTO"),
    });
    expect(basemapFor("light", "k").url).toContain("/light_all/");
  });

  it("falls back to filtered OpenStreetMap tiles without a key", () => {
    const basemap = basemapFor("dark", "");

    expect(basemap.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(basemap.className).toBe("osm-basemap osm-basemap-dark");
    expect(basemap.attribution).toContain("OpenStreetMap</a> contributors");
    expect(basemap.attribution).not.toContain("CARTO");
  });
});
