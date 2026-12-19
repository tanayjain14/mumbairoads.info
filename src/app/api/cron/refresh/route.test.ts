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
      "https://api.github.com/repos/tanayjain14/mumbairoads.info/actions/workflows/refresh-data.yml/dispatches",
      expect.objectContaining({
        method: "POST",
        redirect: "error",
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

  it("logs the rejected dispatch status without disclosing the GitHub response body", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetch).mockResolvedValue(new Response("private details", { status: 401 }));

    const response = await GET(cronRequest("Bearer cron-secret"));

    expect(response.status).toBe(502);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("HTTP 401"));
    expect(log.mock.calls.flat().join(" ")).not.toContain("private details");
    expect(await response.text()).not.toContain("private details");
  });

  it("keeps transport error details out of the logs and response", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetch).mockRejectedValue(new TypeError("private details"));

    const response = await GET(cronRequest("Bearer cron-secret"));

    expect(response.status).toBe(502);
    expect(log.mock.calls.flat().join(" ")).not.toContain("private details");
    expect(await response.text()).not.toContain("private details");
  });
});
