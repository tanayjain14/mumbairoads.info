import { hasValidBearerToken } from "@/lib/bearer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WORKFLOW_DISPATCH_URL =
  "https://api.github.com/repos/tanayjain14/mumbai-roads-monitor/actions/workflows/refresh-data.yml/dispatches";
const GITHUB_TIMEOUT_MS = 15_000;

/**
 * Vercel Cron calls this at 08:07 IST and it starts the refresh-data workflow, because GitHub's
 * own schedule trigger has been starting the job about five hours late. The workflow's schedule
 * stays as a fallback and skips days that are already refreshed (decisions.md D-18).
 */
export async function GET(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET;
  const dispatchToken = process.env.GITHUB_DISPATCH_TOKEN;
  // An unconfigured deployment answers like a wrong token, so callers can't probe its setup.
  if (!cronSecret || !dispatchToken) console.error("CRON_SECRET or GITHUB_DISPATCH_TOKEN is not configured");
  if (!cronSecret || !dispatchToken || !hasValidBearerToken(request.headers.get("authorization"), cronSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let response: Response;
  try {
    response = await fetch(WORKFLOW_DISPATCH_URL, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${dispatchToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "MumbaiRoadsMonitor-VercelCron/1.0",
      },
      body: JSON.stringify({ ref: "main" }),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
  } catch (error) {
    console.error("Could not reach GitHub to dispatch refresh-data", error);
    return Response.json({ error: "GitHub unreachable" }, { status: 502 });
  }

  if (response.status !== 204) {
    console.error(`GitHub rejected the refresh-data dispatch: HTTP ${response.status}`, await response.text());
    return Response.json({ error: `GitHub returned HTTP ${response.status}` }, { status: 502 });
  }

  return Response.json({ dispatched: true });
}
