export function wardToSlug(ward: string): string {
  return ward
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function slugToWard(slug: string, wards: readonly string[]): string | null {
  return buildWardSlugMap(wards).get(slug) ?? null;
}

export function buildWardSlugMap(wards: readonly string[]): Map<string, string> {
  const slugMap = new Map<string, string>();

  for (const ward of wards) {
    const slug = wardToSlug(ward);
    const existingWard = slugMap.get(slug);
    if (existingWard && existingWard !== ward) {
      throw new Error(`Ward slug collision: "${existingWard}" and "${ward}" both map to "${slug}"`);
    }

    slugMap.set(slug, ward);
  }

  return slugMap;
}
