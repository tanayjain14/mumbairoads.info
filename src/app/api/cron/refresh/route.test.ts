import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const originalEnv = { cron: process.env.CRON_SECRET, token: process.env.GITHUB_DISPATCH_TOKEN };
const originalFetch = globalThis.fetch;

function cronRequest(authorization?: string) {
  return new Request("https://example.test/api/cron/refresh", {
    headers: authorization ? { Authorization: authorization } : {},
  });
}

beforeEach(() => {
  process.env.CRON_SECRET = "cron-secret";
  process.env.GITHUB_DISPATCH_TOKEN = "github-token";
  globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 })) as typeof fetch;
});

afterEach(() => {
  process.env.CRON_SECRET = originalEnv.cron;
  process.env.GITHUB_DISPATCH_TOKEN = originalEnv.token;
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("cron refresh trigger", () => {
  it("dispatches the refresh-data workflow on main for an authorized cron call", async () => {
    const response = await GET(cronRequest("Bearer cron-secret"));

    expect(response.status).toBe(200);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.github.com/repos/tanayjain14/mumbai-roads-monitor/actions/workflows/refresh-data.yml/dispatches",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ ref: "main" }),
        headers: expect.objectContaining({ Authorization: "Bearer github-token" }),
      }),
    );
  });

  it("fails closed when either secret is missing", async () => {
    delete process.env.GITHUB_DISPATCH_TOKEN;

    const response = await GET(cronRequest("Bearer cron-secret"));

    expect(response.status).toBe(401);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("rejects callers without the cron secret", async () => {
    const response = await GET(cronRequest("Bearer guess"));

    expect(response.status).toBe(401);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("reports a GitHub rejection as a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("Bad credentials", { status: 401 })) as typeof fetch;

    const response = await GET(cronRequest("Bearer cron-secret"));

    expect(response.status).toBe(502);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("HTTP 401"), "Bad credentials");
  });

  it("reports an unreachable GitHub as a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed")) as typeof fetch;

    const response = await GET(cronRequest("Bearer cron-secret"));

    expect(response.status).toBe(502);
  });
});
