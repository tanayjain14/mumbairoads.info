import { hasValidBearerToken } from "@/lib/bearer-auth";
import { fetchBmcDataSnapshot } from "@/lib/data/refresh-server";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const configuredToken = process.env.CLOUD_REFRESH_TOKEN;
  if (!configuredToken) {
    return Response.json({ error: "Cloud refresh is not configured" }, { status: 503 });
  }

  if (!hasValidBearerToken(request.headers.get("authorization"), configuredToken)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const snapshot = await fetchBmcDataSnapshot();
    return Response.json(snapshot, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Mumbai-region BMC refresh failed", error);
    return Response.json({ error: "BMC refresh failed" }, { status: 502 });
  }
}
