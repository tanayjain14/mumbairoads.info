import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ActiveTendersFile } from "../../src/lib/data/types";
import {
  assertValidActiveTendersFile,
  MAHATENDERS_SOURCE,
  mergeActiveTender,
  parseOrganisationTenderLink,
  parseRoadTenderListing,
  parseRupees,
  parseTenderDetail,
  parseWardHint,
} from "../refresh-tenders";

const fixturesDir = path.resolve("scripts/__tests__/fixtures");

function fixture(name: string): string {
  return readFileSync(path.join(fixturesDir, name), "utf8");
}

describe("refresh-tenders parser", () => {
  it("extracts the MCGM count link from the real organisation page", () => {
    const { href, count } = parseOrganisationTenderLink(fixture("mahatenders-organisations.html"));

    expect(count).toBe(516);
    expect(href).toContain("page=FrontEndTendersByOrganisation");
    expect(href).toContain("service=direct");
    expect(href).toContain("sp=");
  });

  it("rejects a successful organisation page without MCGM rather than publishing no tenders", () => {
    const html = fixture("mahatenders-organisations.html")
      .replaceAll("Municipal Corporation of Greater Mumbai", "Another Municipal Corporation");
    expect(() => parseOrganisationTenderLink(html)).toThrow(/Could not find Municipal Corporation of Greater Mumbai/);
  });

  it("extracts Roads rows and excludes Traffic sub-department rows from the real MCGM listing page", () => {
    const listingHtml = fixture("mahatenders-mcgm-listing.html");
    expect(listingHtml).toContain("Deputy Chief Engineer (Traffic)");

    const rows = parseRoadTenderListing(listingHtml, 516);

    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.orgChain.includes("Roads and Traffic Department"))).toBe(true);
    expect(rows.every((row) => row.orgChain.includes("Deputy Chief Engineer (Roads)"))).toBe(true);
    expect(rows.every((row) => !/\(Traffic\)/.test(row.orgChain))).toBe(true);
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          refNo: "AC-216",
          tenderId: "2026_MCGM_1314001_1",
          closingDate: "11-Jul-2026 04:00 PM",
        }),
      ]),
    );
  });

  it("distinguishes a complete no-Roads day from a partial listing and department drift", () => {
    const html = fixture("mahatenders-mcgm-listing.html");
    const noRoads = html.replaceAll("(Roads)", "(Traffic)");
    expect(parseRoadTenderListing(noRoads, 516)).toEqual([]);
    expect(() => parseRoadTenderListing(noRoads, 517)).toThrow(/Incomplete/);
    expect(() => parseRoadTenderListing(html.replaceAll("Roads and Traffic Department", "Road Division"), 516))
      .toThrow(/Unrecognised/);
    const variant = html.replaceAll("Roads and Traffic Department", "Roads &amp; Traffic Department").replace("S.No", "S. No.");
    expect(parseRoadTenderListing(variant, 516).map((row) => row.tenderId)).toEqual([
      "2026_MCGM_1313999_1", "2026_MCGM_1314001_1", "2026_MCGM_1299887_2",
    ]);
  });

  it("extracts detail facts from the real AC-216 detail page", () => {
    const detail = parseTenderDetail(fixture("mahatenders-detail-ac216.html"));

    expect(detail).toMatchObject({
      refNo: "AC-216",
      tenderId: "2026_MCGM_1314001_1",
      category: "Civil Works - Roads / Attending Pothole-Bad Patches",
      estValueRupees: 18500000,
      emdRupees: 185000,
      closingDate: "11-Jul-2026 04:00 PM",
      openingDate: "13-Jul-2026 04:10 PM",
      orgChain: "Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City",
    });
  });

  it("merges listing and detail records into the served active tender shape", () => {
    const listing = parseRoadTenderListing(fixture("mahatenders-mcgm-listing.html"), 516).find(
      (row) => row.tenderId === "2026_MCGM_1314001_1",
    );
    expect(listing).toBeDefined();
    expect(() => mergeActiveTender(listing!, parseTenderDetail("<html>Sign in</html>"))).toThrow(/detail page/);

    const tender = mergeActiveTender(listing!, parseTenderDetail(fixture("mahatenders-detail-ac216.html")));

    expect(tender).toMatchObject({
      refNo: "AC-216",
      tenderId: "2026_MCGM_1314001_1",
      estValueRupees: 18500000,
      emdRupees: 185000,
      wardHint: "A/B/C/D/E",
    });
  });

  it("parses rupee values and ward hints conservatively", () => {
    expect(parseRupees(" 1,85,00,000 ")).toBe(18500000);
    expect(parseRupees("NA")).toBeNull();
    expect(parseWardHint("A, B, C, D and E Wards")).toBe("A/B/C/D/E");
    expect(parseWardHint("K/N ward")).toBe("K/N");
    expect(parseWardHint("M-West ward")).toBe("M/W");
    expect(parseWardHint("City Division")).toBeNull();
  });

  it("rejects repeated ids and impossible dates while allowing a verified empty list", () => {
    const valid: ActiveTendersFile = {
      scrapedAt: "2026-07-04T00:00:00.000Z",
      source: MAHATENDERS_SOURCE,
      tenders: [
        {
          refNo: "AC-216",
          tenderId: "2026_MCGM_1314001_1",
          title: "Title",
          workDescription: "Description",
          category: "Civil Works - Roads",
          estValueRupees: 18500000,
          emdRupees: 185000,
          ePublishedDate: "04-Jul-2026 11:00 AM",
          closingDate: "11-Jul-2026 04:00 PM",
          openingDate: "13-Jul-2026 04:10 PM",
          orgChain: "Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City",
          wardHint: "A/B/C/D/E",
        },
      ],
    };

    expect(() => assertValidActiveTendersFile(valid)).not.toThrow();
    const [row] = valid.tenders;
    expect(() => assertValidActiveTendersFile({ ...valid, tenders: [row, row] })).toThrow(/duplicate/);
    for (const closingDate of ["31-Jun-2026 04:00 PM", "07-Jul-2026 04:77 PM", "TBD"]) {
      expect(() => assertValidActiveTendersFile({ ...valid, tenders: [{ ...row, closingDate }] })).toThrow(/closingDate/);
    }
    // A day with no open Roads tenders is written as an empty list with its timestamp.
    expect(() => assertValidActiveTendersFile({ ...valid, tenders: [] })).not.toThrow();
  });
});
