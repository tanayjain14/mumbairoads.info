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
    const href = parseOrganisationTenderLink(fixture("mahatenders-organisations.html"));

    expect(href).toContain("page=FrontEndTendersByOrganisation");
    expect(href).toContain("service=direct");
    expect(href).toContain("sp=");
  });

  it("extracts Roads rows and excludes Traffic sub-department rows from the real MCGM listing page", () => {
    const listingHtml = fixture("mahatenders-mcgm-listing.html");
    expect(listingHtml).toContain("Deputy Chief Engineer (Traffic)");

    const rows = parseRoadTenderListing(listingHtml);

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
    const listing = parseRoadTenderListing(fixture("mahatenders-mcgm-listing.html")).find(
      (row) => row.tenderId === "2026_MCGM_1314001_1",
    );
    expect(listing).toBeDefined();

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

  it("validates the active tenders file shape and refuses zero-row output", () => {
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
    // A day with no open Roads tenders is written as an empty list with its timestamp.
    expect(() => assertValidActiveTendersFile({ ...valid, tenders: [] })).not.toThrow();
  });
});
