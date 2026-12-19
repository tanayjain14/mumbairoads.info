import { hasValidBearerToken } from "@/lib/bearer-auth";
import { fetchActiveTenders } from "../../../../../scripts/refresh-tenders";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request): Promise<Response> {
  const configuredToken = process.env.CLOUD_REFRESH_TOKEN;
  if (!configuredToken || !hasValidBearerToken(request.headers.get("authorization"), configuredToken)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  try {
    return Response.json(await fetchActiveTenders(), { headers });
  } catch {
    console.error("Mumbai-region tender refresh failed");
    return Response.json({ error: "Tender refresh failed" }, { status: 502, headers });
  }
}
