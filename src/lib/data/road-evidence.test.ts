import { describe, expect, it } from "vitest";
import fixture from "./fixtures/projects.fixture.json";
import { dashboardProjectsJson } from "./road-evidence";
import { roadEvidence, type RoadEvidence } from "./road-sources";
import type { DashboardProject, Project } from "./types";

function roadEvidenceByProject(projects: Project[], day: string) {
  const rows: DashboardProject[] = JSON.parse(dashboardProjectsJson(projects));
  const results = new Map<string, RoadEvidence>();
  for (const project of rows) {
    const item = roadEvidence(project, day);
    if (item.order || item.tender) results.set(project.id, item);
  }
  return results;
}

const today = "2026-12-19";
const quarry: Project = {
  ...fixture[0],
  id: "quarry-road-bhandup-west-s-2026-01-01",
  roadName: "Quarry Road, Bhandup West",
  status: "In Progress",
  workCode: "E-322",
  ward: "S",
};

describe("BMC schedules and signed police orders", () => {
  it("keeps a culvert closure separate from the completed Mulund East road project", () => {
    const road: Project = {
      ...quarry, id: "nanepada-road-t-2024-12-21", ward: "T", roadName: "Nanepada Road", status: "Completed",
    };
    const result = roadEvidenceByProject([Object.freeze(road)], today);
    expect(result.get(road.id)).toMatchObject({
      tender: { reference: "E-322", page: 71, row: 256 },
      order: {
        number: 215, from: "2026-10-20", through: "2027-05-31", restriction: expect.stringContaining("culvert"),
        url: expect.stringContaining("/823787/"),
      },
    });
  });

  it("connects E-322 row 209 and order 234 without attributing the restriction to the intersecting street", () => {
    const samarth = { ...quarry, id: "another", roadName: "Samarth Nagar Road, Quarry Road to MHADA office, Bhandup (W)." };
    const result = roadEvidenceByProject([quarry, samarth], today);
    expect(result.get(quarry.id)).toMatchObject({
      tender: {
        kind: "road-tender", reference: "E-322", page: 70, row: 209, issuedOn: "2024-02-02",
        document: "ETH_8000061452_200224.pdf",
        terms: { page: 175, summary: expect.stringContaining("280 mm") },
      },
      order: {
        number: 234, issuedOn: "2026-11-23", from: "2026-11-24", through: "2027-05-15",
        restriction: expect.stringContaining("from Samarth Nagar towards LBS Marg"),
        alternative: expect.stringContaining("Tank Road"), url: expect.stringContaining("/824182/"),
      },
    });
    expect(result.get(samarth.id)?.tender?.row).toBe(199);
    expect(result.get(samarth.id)?.order).toBeUndefined();
  });

  it("keeps the conditional Dadar order independent of a Not Started project and distinguishes Worli exceptions", () => {
    const balu: Project = { ...quarry, id: "p-balu-marg-g-s-x", roadName: "P.Balu Marg", ward: "G/S", workCode: "C-320", status: "Not Started" };
    const worli = { ...balu, id: "shankarrao-naram-path-g-s-2025-10-10", roadName: "Shankarrao Naram Path" };
    const result = roadEvidenceByProject([Object.freeze(balu), worli], today);
    expect(result.get(balu.id)).toMatchObject({
      tender: { reference: "C-320", page: 74, row: 278, terms: { page: 173 } },
      order: { number: 238, issuedOn: "2026-11-26", from: "2026-11-27", restriction: expect.stringContaining("as needed") },
    });
    expect(result.get(worli.id)).toMatchObject({
      tender: { page: 74, row: 276 },
      order: { number: 243, through: "2027-05-31", restriction: expect.stringContaining("Hanuman Galli") },
    });
  });

  it.each(["2026-11-23", "2026-11-24", "2027-05-15", "2027-05-16"])("uses inclusive order dates on %s, independent of the bid", (day) => {
    const item = roadEvidenceByProject([quarry], day).get(quarry.id);
    expect(item?.tender?.row).toBe(209);
    expect(Boolean(item?.order)).toBe(["2026-11-24", "2027-05-15"].includes(day));
  });

  it.each([
    ["W-445", "H/E", "Khandwala road no. 01", "HE-C-WS-CCRD-07", 107, 10],
    ["W-446", "K/W", "Lokhandwala Cross Road 01", "HE-C-WS-CCRD-08", 110, 81],
    ["W-447", "R/N", "Vivek Kambali Road", "HE-C-WS-CCRD-09", 118, 218],
  ] as const)("distinguishes %s water proposals from road bids", (workCode, ward, roadName, reference, page, row) => {
    const result = roadEvidenceByProject([{ ...quarry, id: "water", workCode, ward, roadName }], today);
    expect(result.get("water")?.tender).toEqual({
      kind: "water-tender", reference, page, row, issuedOn: expect.stringMatching(/^2024-/),
      document: expect.stringMatching(/^ETH_\d+_Draft Tender\.pdf$/),
    });
  });

  it("rejects a repeated bid name, connections without main quantities, IMPROV-19, a wrong ward, and missing work codes", () => {
    const result = roadEvidenceByProject([
      { ...quarry, id: "double", roadName: "Old Agra Road", ward: "T" }, // E-322 rows 229 and 230
      { ...quarry, id: "connections", roadName: "Jankidevi School Road", ward: "K/W", workCode: "W-446" },
      { ...quarry, id: "other-scheme", roadName: "RSC-16, Sector-9", ward: "R/C", workCode: "W-447" },
      { ...quarry, id: "unknown", roadName: "Dmart lane", ward: "K/W", workCode: null },
      { ...quarry, ward: "T" },
      { ...quarry, status: "Deleted" },
    ], today);
    expect(result.size).toBe(0);
  });

  it("refuses ambiguous projects and does not transfer reviewed orders to lookalikes", () => {
    const a = { ...quarry, id: "a" };
    const b = { ...quarry, id: "b", roadName: "QUARRY ROAD,  BHANDUP WEST" };
    expect(roadEvidenceByProject([a, b], today).size).toBe(0);
    expect(roadEvidenceByProject([a], today).get("a")?.order).toBeUndefined();
    expect(roadEvidenceByProject([{ ...quarry, workCode: null }], today).get(quarry.id)?.order?.number).toBe(234);
  });
});
