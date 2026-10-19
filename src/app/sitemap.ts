import type { MetadataRoute } from "next";
import { loadStaticRoadData } from "@/lib/data/static-load";
import { wardToSlug } from "@/lib/data/ward-slug";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const { projects, meta } = loadStaticRoadData();
  const wards = new Set(projects.filter((project) => project.status !== "Deleted").map((project) => project.ward));
  const paths = [
    "/",
    "/monsoon",
    "/deleted",
    "/methodology",
    "/bmc-data-gaps",
    "/how-road-work-happens",
    ...Array.from(wards)
      .filter((ward): ward is string => Boolean(ward))
      .sort()
      .map((ward) => `/ward/${wardToSlug(ward)}`),
  ];

  return paths.map((path) => ({ url: `${SITE_URL}${path}`, lastModified: meta.scrapedAt }));
}
