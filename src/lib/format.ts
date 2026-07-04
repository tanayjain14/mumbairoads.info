export function formatTimestampIST(timestamp: string | undefined): string {
  if (!timestamp) return "Unavailable";

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;

  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)} IST`;
}

export function formatCurrency(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function bmcImageUrl(imagePath: string): string {
  const normalizedPath = imagePath.replace(/^\/+/, "");
  const encodedPath = normalizedPath.split("/").map(encodeURIComponent).join("/");
  return `https://roads.mcgm.gov.in:3000/${encodedPath}`;
}
