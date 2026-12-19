import { afterEach, describe, expect, it, vi } from "vitest";

const refreshMocks = vi.hoisted(() => ({
  fetchBmcDataSnapshot: vi.fn(),
}));

vi.mock("@/lib/data/refresh-server", () => refreshMocks);

import { hasValidBearerToken } from "@/lib/bearer-auth";
import { GET } from "./route";

const originalToken = process.env.CLOUD_REFRESH_TOKEN;

afterEach(() => {
  process.env.CLOUD_REFRESH_TOKEN = originalToken;
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("cloud BMC refresh route", () => {
  it("fails closed when the secret is not configured", async () => {
    delete process.env.CLOUD_REFRESH_TOKEN;

    const response = await GET(new Request("https://example.test/api/cloud-refresh/bmc"));

    expect(response.status).toBe(401);
    expect(refreshMocks.fetchBmcDataSnapshot).not.toHaveBeenCalled();
  });

  it("rejects an invalid bearer token", async () => {
    process.env.CLOUD_REFRESH_TOKEN = "correct-token";
    const request = new Request("https://example.test/api/cloud-refresh/bmc", {
      headers: { Authorization: "Bearer wrong-token" },
    });

    const response = await GET(request);

    expect(response.status).toBe(401);
    expect(refreshMocks.fetchBmcDataSnapshot).not.toHaveBeenCalled();
  });

  it("returns a no-store snapshot for the configured token", async () => {
    process.env.CLOUD_REFRESH_TOKEN = "correct-token";
    refreshMocks.fetchBmcDataSnapshot.mockResolvedValue({ projects: [], marker: "snapshot" });
    const request = new Request("https://example.test/api/cloud-refresh/bmc", {
      headers: { Authorization: "Bearer correct-token" },
    });

    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toMatchObject({ marker: "snapshot" });
  });

  it("keeps upstream error details out of the logs and response", async () => {
    process.env.CLOUD_REFRESH_TOKEN = "correct-token";
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    refreshMocks.fetchBmcDataSnapshot.mockRejectedValueOnce(new Error("private details"));
    const request = new Request("https://example.test/api/cloud-refresh/bmc", {
      headers: { Authorization: "Bearer correct-token" },
    });

    const response = await GET(request);

    expect(response.status).toBe(502);
    expect(log.mock.calls.flat().join(" ")).not.toContain("private details");
    expect(await response.text()).not.toContain("private details");
  });

  it("uses a length-safe constant-time bearer comparison", () => {
    expect(hasValidBearerToken("Bearer abc", "abc")).toBe(true);
    expect(hasValidBearerToken("Bearer abd", "abc")).toBe(false);
    expect(hasValidBearerToken("Bearer abc-longer", "abc")).toBe(false);
    expect(hasValidBearerToken(null, "abc")).toBe(false);
  });
});
