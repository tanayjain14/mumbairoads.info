import { describe, expect, it } from "vitest";
import {
  canonicalizeContractor,
  canonicalizeWard,
  normalizeNameForJoin,
  projectSlugId,
  toIsoDate,
  toPercentProgress,
} from "../normalization";

describe("data normalization", () => {
  it("canonicalizes contractor names after stripping package work-code suffixes", () => {
    expect(canonicalizeContractor("M/s NCC Ltd. W-421")).toEqual({
      contractor: "M/s NCC Ltd",
      contractorRaw: "M/s NCC Ltd. W-421",
      workCode: "W-421",
    });

    expect(canonicalizeContractor("M/s N.C.C Ltd")).toEqual({
      contractor: "M/s NCC Ltd",
      contractorRaw: "M/s N.C.C Ltd",
      workCode: null,
    });

    expect(canonicalizeContractor("M/s. Eagle Infra India Pvt. Ltd. E-289.")).toEqual({
      contractor: "M/s Eagle Infra India Pvt Ltd",
      contractorRaw: "M/s. Eagle Infra India Pvt. Ltd. E-289.",
      workCode: "E-289",
    });
  });

  it("builds project ids from roadName, ward, and startDate with nulls as x", () => {
    expect(projectSlugId("Khernagar Road no. 04", "H/E", "2025-01-01")).toBe(
      "khernagar-road-no-04-h-e-2025-01-01",
    );
    expect(projectSlugId("G B Jukar", "K/W", null)).toBe("g-b-jukar-k-w-x");
  });

  it("canonicalizes ward objects from the road layer", () => {
    expect(canonicalizeWard({ wardName: " K / W ", zoneName: "Zone - IV WS" })).toEqual({
      ward: "K/W",
      zone: "WS",
    });
  });

  it("normalizes dates and join keys predictably", () => {
    expect(toIsoDate("2023-04-01T00:00:00.000Z")).toBe("2023-04-01");
    expect(toIsoDate("")).toBeNull();
    expect(normalizeNameForJoin(" Patel wadi Road , Malad (West) ")).toBe(
      "patel wadi road malad west",
    );
  });

  it("parses PQC progress only inside 0-100 bounds", () => {
    expect(toPercentProgress(55.26)).toBe(55.26);
    expect(toPercentProgress("100")).toBe(100);
    expect(toPercentProgress(" 0 ")).toBe(0);
    expect(toPercentProgress("   ")).toBeNull();
    expect(toPercentProgress(false)).toBeNull();
    expect(toPercentProgress([100])).toBeNull();
    expect(toPercentProgress(-1)).toBeNull();
    expect(toPercentProgress(100.01)).toBeNull();
    expect(toPercentProgress("not a number")).toBeNull();
  });

  it("rejects rolled and ambiguous dates and preserves the Mumbai calendar day", () => {
    expect(toIsoDate("2026-02-29T00:00:00Z")).toBeNull();
    expect(toIsoDate("2024-02-29")).toBe("2024-02-29");
    expect(toIsoDate("2026-04-31")).toBeNull();
    expect(toIsoDate("03/04/2026")).toBeNull();
    expect(toIsoDate("2026-05-31T00:00:00+05:30")).toBe("2026-05-31");
    expect(toIsoDate("2026-05-30T18:30:00Z")).toBe("2026-05-31");
  });
});
