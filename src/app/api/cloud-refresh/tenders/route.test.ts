// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCloudTenders } from "../../../../../scripts/refresh-tenders";
import { GET } from "./route";

const endpoint = "https://mumbairoads.info/api/cloud-refresh/tenders";
const organisation = `<table><tr><td>1</td><td>Municipal Corporation of Greater Mumbai</td>
  <td><a href="/nicgep/app?page=FrontEndTendersByOrganisation&service=direct&sp=mcgm">1</a></td></tr></table>`;
const listing = `<table>
  <tr><th>S.No</th><th>e-Published Date</th><th>Closing Date</th><th>Opening Date</th>
    <th>Title and Ref.No./Tender ID</th><th>Organisation Chain</th></tr>
  <tr><td>1</td><td>04-Jul-2026 11:00 AM</td><td>11-Jul-2026 04:00 PM</td><td>13-Jul-2026 04:10 PM</td>
    <td><a href="/nicgep/app?page=FrontEndViewTender&sp=ac216">[Pothole repairs]</a>[AC-216][2026_MCGM_1314001_1]</td>
    <td>Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City</td></tr>
</table>`;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cloud tender refresh", () => {
  it.each([undefined, "different-token"])("rejects missing or mismatched credentials before scraping", async (token) => {
    vi.stubEnv("CLOUD_REFRESH_TOKEN", token);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request(endpoint, { headers: { Authorization: "Bearer test-token" } }));
    expect(response.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns the scraped tender through the authenticated proxy when the runner cannot reach mahatenders", async () => {
    vi.stubEnv("CLOUD_REFRESH_TOKEN", "test-token");
    vi.stubEnv("TENDERS_REFRESH_PROXY_TOKEN", "test-token");
    const detail = readFileSync("scripts/__tests__/fixtures/mahatenders-detail-ac216.html", "utf8");
    const portal = vi.fn()
      .mockResolvedValueOnce(new Response(organisation, { headers: { "Set-Cookie": "session=one; Secure" } }))
      .mockResolvedValueOnce(new Response(listing))
      .mockResolvedValueOnce(new Response(detail));
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url !== endpoint) throw new TypeError("fetch failed");
      expect(init.redirect).toBe("error");
      vi.stubGlobal("fetch", portal);
      const response = await GET(new Request(url, init));
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      return response;
    });

    const snapshot = await fetchCloudTenders();
    expect(snapshot.tenders).toMatchObject([
      { tenderId: "2026_MCGM_1314001_1", refNo: "AC-216", estValueRupees: 18_500_000, wardHint: "A/B/C/D/E" },
    ]);
    for (const [url, init] of portal.mock.calls) {
      expect(new URL(url).origin).toBe("https://mahatenders.gov.in");
      expect(init.redirect).toBe("error");
      expect(new Headers(init.headers).has("authorization")).toBe(false);
    }
    expect(portal.mock.calls[1][1].headers.Cookie).toBe("session=one");
  });

  it.each([
    ["a missing MCGM row", "<title>Maintenance at elsewhere.test</title>"],
    ["an off-site listing", organisation.replace("/nicgep/app", "https://elsewhere.test/private")],
  ])("rejects HTTP 200 with %s without following links or disclosing the page", async (_, page) => {
    vi.stubEnv("CLOUD_REFRESH_TOKEN", "test-token");
    const fetch = vi.fn().mockResolvedValueOnce(new Response(page, { headers: { "Set-Cookie": "session=one" } }));
    vi.stubGlobal("fetch", fetch);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(new Request(endpoint, { headers: { Authorization: "Bearer test-token" } }));
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: "Tender refresh failed" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain("elsewhere.test");
  });

  it.each([
    { reason: "stale", scrapedAt: "2020-11-28T03:33:30.915Z", tenders: [] },
    { reason: "future", scrapedAt: "2099-12-19T03:33:30.915Z", tenders: [] },
    { reason: "malformed", scrapedAt: new Date().toISOString(), tenders: [{}] },
  ])("rejects a $reason snapshot even when the proxy returns 200", async ({ scrapedAt, tenders }) => {
    vi.stubEnv("TENDERS_REFRESH_PROXY_TOKEN", "test-token");
    const response = Response.json({ source: "https://mahatenders.gov.in", scrapedAt, tenders });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(fetchCloudTenders()).rejects.toThrow();
  });
});
