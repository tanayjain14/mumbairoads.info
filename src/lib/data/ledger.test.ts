import { describe, expect, it } from "vitest";
import { deletedRoads, ledgerAliases, mergeSnapshotIntoLedger, type ProjectLedger } from "./ledger";
import type { Project } from "./types";

const DAY1 = "2026-10-12T03:33:00.000Z";
const DAY2 = "2026-10-13T03:33:00.000Z";

describe("mergeSnapshotIntoLedger", () => {
  it("keeps a road's public id when BMC rewrites its start date, and resolves the new id", () => {
    const day1 = merge(null, [project("brelvy-a-x", "S A Brelvy Road", { status: "Not Started" })], DAY1);
    const day2 = merge(
      day1.ledger,
      [project("brelvy-a-2026-10-01", "S A Brelvy Road", { status: "In Progress", startDate: "2026-10-01" })],
      DAY2
    );

    expect(day2.publicIds.get("brelvy-a-2026-10-01")).toBe("brelvy-a-x");
    expect(ledgerAliases(day2.ledger)).toEqual({ "brelvy-a-2026-10-01": "brelvy-a-x" });
    expect(day2.ledger.entries[0]?.changes).toEqual([
      { on: "2026-10-13", field: "status", from: "Not Started", to: "In Progress" },
      { on: "2026-10-13", field: "startDate", from: null, to: "2026-10-01" },
    ]);
  });

  it("remembers an overdue road as it stood before BMC deleted it", () => {
    const overdue = project("kumbharwada-c-2025-11-12", "3rd Kumbharwada Road", {
      status: "In Progress",
      startDate: "2025-11-12",
      endDate: "2026-05-31",
      timeline: {
        excavation: { plannedStart: null, plannedEnd: null },
        ducting: { plannedStart: null, plannedEnd: null },
        concreting: { plannedStart: null, plannedEnd: null },
        pqcPercentProgress: 52,
        pqcCompletedOn: null,
      },
    });
    const day1 = merge(null, [overdue], DAY1);
    const day2 = merge(day1.ledger, [{ ...overdue, id: "kumbharwada-c-x", status: "Deleted", startDate: null }], DAY2);

    expect(day2.publicIds.get("kumbharwada-c-x")).toBe("kumbharwada-c-2025-11-12");
    const [deleted] = deletedRoads(day2.ledger);
    expect(deleted).toMatchObject({
      id: "kumbharwada-c-2025-11-12",
      deletedOn: "2026-10-13",
      disruptionBefore: "overdue",
      daysOverdueAtDeletion: 135,
      before: { status: "In Progress", pqcPercentProgress: 52 },
    });
  });

  it("does not merge two projects on the same road and ward that differ by end date", () => {
    const ncc = project("library-h-w-2023-12-01", "National Library Road", { endDate: "2024-05-31" });
    const aic = project("library-h-w-2024-11-08", "National Library Road", { endDate: "2025-05-31" });
    const day1 = merge(null, [ncc, aic], DAY1);
    // BMC clears both start dates; the pipeline then disambiguates the ids by end date.
    const day2 = merge(
      day1.ledger,
      [
        { ...aic, id: "library-h-w-x-2025-05-31", startDate: null },
        { ...ncc, id: "library-h-w-x-2024-05-31", startDate: null },
      ],
      DAY2
    );

    expect(day2.publicIds.get("library-h-w-x-2024-05-31")).toBe("library-h-w-2023-12-01");
    expect(day2.publicIds.get("library-h-w-x-2025-05-31")).toBe("library-h-w-2024-11-08");
  });

  it("never gives a new project an id that an existing road was published under", () => {
    const day1 = merge(null, [project("road-a-x", "Road")], DAY1);
    const day2 = merge(day1.ledger, [project("road-a-2026-01-01", "Road", { startDate: "2026-01-01" })], DAY2);
    // A genuinely new project now arrives with the original road's earlier id as its pipeline id.
    const day3 = merge(
      day2.ledger,
      [
        project("road-a-2026-01-01", "Road", { startDate: "2026-01-01" }),
        project("road-a-x", "Road", { endDate: "2027-05-31" }),
      ],
      "2026-10-14T03:33:00.000Z"
    );

    expect(day3.publicIds.get("road-a-2026-01-01")).toBe("road-a-x");
    expect(day3.publicIds.get("road-a-x")).toBe("road-a-x-2");
  });
});

function merge(previous: ProjectLedger | null, projects: Project[], scrapedAt: string) {
  return mergeSnapshotIntoLedger(previous, projects, scrapedAt);
}

function project(id: string, roadName: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    roadName,
    workCode: null,
    contractor: "M/s NCC Ltd",
    contractorRaw: "M/s NCC Ltd",
    ward: "A",
    zone: null,
    roadType: null,
    lengthM: 100,
    widthM: null,
    status: "Not Started",
    startDate: null,
    endDate: "2026-05-31",
    imagePath: null,
    hasGeometry: false,
    geometryIds: [],
    ...overrides,
  };
}
