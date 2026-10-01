/** Presentation for ContractorDossier.overdue_share, shared by the dashboard and ward reports. */
export function formatOverdueShare(share: number | null): string {
  return share === null ? "—" : `${share}%`;
}

export function overdueShareTone(share: number | null): string {
  if (share === null) return "text-text-muted";
  if (share > 40) return "text-accent-red";
  if (share > 15) return "text-accent-orange";
  return "text-accent-green";
}
