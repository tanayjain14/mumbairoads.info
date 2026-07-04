import { describe, expect, it } from "vitest";
import projectsJson from "../../../../public/data/projects.json";
import { WARD_OFFICES, wardOffice } from "../ward-offices";
import type { Project } from "../types";

const projects = projectsJson as Project[];

describe("wardOffice", () => {
  it("covers every live ward code in projects.json", () => {
    const liveWardCodes = Array.from(
      new Set(projects.map((project) => project.ward).filter((ward): ward is string => Boolean(ward))),
    ).sort();
    const missingWardCodes = liveWardCodes.filter((ward) => wardOffice(ward) === null);

    expect(liveWardCodes).toHaveLength(24);
    expect(Object.keys(WARD_OFFICES).sort()).toEqual(liveWardCodes);
    expect(missingWardCodes).toEqual([]);
  });

  it("hard-codes irregular Assistant Commissioner email codes", () => {
    expect(wardOffice("M/E")).toEqual({ acEmail: "ac.meast@mcgm.gov.in" });
    expect(wardOffice("H/E")).toEqual({ acEmail: "ac.heast@mcgm.gov.in" });
  });

  it("returns null for blank or unknown wards", () => {
    expect(wardOffice(null)).toBeNull();
    expect(wardOffice("")).toBeNull();
    expect(wardOffice("UNKNOWN")).toBeNull();
  });
});
