import { describe, expect, it } from "vitest";
import type { Project } from "@/lib/data/types";
import { searchContractors, searchRoads } from "./match";

describe("searchRoads", () => {
  it("matches punctuation-insensitive and case-insensitive road names", () => {
    const results = searchRoads(
      [
        projectWith("sv", "S.V. Road"),
        projectWith("other", "Linking Road"),
      ],
      "sv road",
      6
    );

    expect(results.map((project) => project.roadName)).toEqual(["S.V. Road"]);
  });

  it("matches names whose words BMC joins with dots and no spaces", () => {
    const projects = [
      projectWith("joined", "S.V.Road (Side Strip) from J.P.Road to V.M.Road"),
      projectWith("nair", "A.B.Nair Road"),
      projectWith("spaced", "M G Road"),
      projectWith("other", "Linking Road"),
    ];

    expect(searchRoads(projects, "SV Road", 6).map((project) => project.id)).toEqual(["joined"]);
    expect(searchRoads(projects, "A.B. Nair Road", 6).map((project) => project.id)).toEqual(["nair"]);
    expect(searchRoads(projects, "M.G. Road", 6).map((project) => project.id)).toEqual(["spaced"]);
  });

  it("ranks prefix matches before mid-string matches, then alphabetically", () => {
    const results = searchRoads(
      [
        projectWith("mid-a", "Old SV Road"),
        projectWith("prefix-b", "SV Road West"),
        projectWith("prefix-a", "SV Road East"),
      ],
      "sv road",
      6
    );

    expect(results.map((project) => project.id)).toEqual(["prefix-a", "prefix-b", "mid-a"]);
  });

  it("respects limits and excludes Deleted projects", () => {
    const results = searchRoads(
      [
        projectWith("a", "Alpha Road"),
        projectWith("deleted", "Alpha Deleted Road", { status: "Deleted" }),
        projectWith("b", "Alpha Street"),
      ],
      "alpha",
      1
    );

    expect(results.map((project) => project.id)).toEqual(["a"]);
  });
});

describe("searchContractors", () => {
  it("matches canonical contractor names with punctuation-insensitive substring semantics", () => {
    const results = searchContractors(["M/s NCC Ltd", "M/s GHV Pvt Ltd"], "ms ncc", 4);

    expect(results).toEqual(["M/s NCC Ltd"]);
  });

  it("ranks prefix matches before mid-string matches and respects limits", () => {
    const results = searchContractors(["Road Makers", "Makers Infra", "Make Build"], "make", 2);

    expect(results).toEqual(["Make Build", "Makers Infra"]);
  });
});

function projectWith(id: string, roadName: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    roadName,
    workCode: null,
    contractor: "M/s Test Contractor",
    contractorRaw: "M/s Test Contractor",
    ward: "A",
    zone: null,
    roadType: "Concrete",
    lengthM: 100,
    widthM: 10,
    status: "In Progress",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    imagePath: null,
    hasGeometry: true,
    geometryIds: [id],
    ...overrides,
  };
}
