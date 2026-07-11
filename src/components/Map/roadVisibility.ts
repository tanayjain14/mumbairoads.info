/**
 * Decides whether a road-layer feature is drawn on the map.
 *
 * The selected road is always drawn, even when the active filters exclude it,
 * so the detail panel and the map never disagree about the current selection.
 */
export function isRoadFeatureVisible({
  projectId,
  selectedProjectId,
  visibleProjectIds,
  hasActiveFilters,
}: {
  projectId: string | null;
  selectedProjectId: string | null | undefined;
  visibleProjectIds: ReadonlySet<string>;
  hasActiveFilters: boolean;
}): boolean {
  if (selectedProjectId && projectId === selectedProjectId) return true;
  if (projectId) return visibleProjectIds.has(projectId);
  return !hasActiveFilters;
}
