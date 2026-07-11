import { describe, expect, it, afterEach, vi } from "vitest";
import {
  bmcCompletionEvidenceLabels,
  bmcConflictingEvidenceLabels,
  hasBmcDateConflict,
  isQuarantinedFromStats,
  daysOverdue,
  deriveDisruption,
  istDateOfInstant,
  missedMonsoonDeadline,
  monsoonDeadline,
  todayIST,
} from "./derive";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import type { Project } from "./types";

const projectsFixture = projectsFixtureJson as Project[];
const baseProject: Project = projectsFixture[0];

function projectWith(overrides: Partial<Project>): Project {
  return { ...baseProject, imagePath: null, timeline: undefined, ...overrides };
}

function inProgressTimeline(
  pqcPercentProgress: number | null,
  pqcCompletedOn: string | null = null
): Project["timeline"] {
  return {
    excavation: { plannedStart: null, plannedEnd: null },
    ducting: { plannedStart: null, plannedEnd: null },
    concreting: { plannedStart: null, plannedEnd: null },
    pqcPercentProgress,
    pqcCompletedOn,
  };
}

describe("deriveDisruption", () => {
  it("maps non-date statuses directly", () => {
    expect(deriveDisruption(projectWith({ status: "Completed" }), "2026-07-04")).toBe("completed");
    expect(deriveDisruption(projectWith({ status: "On Hold" }), "2026-07-04")).toBe("on_hold");
    expect(deriveDisruption(projectWith({ status: "Not Started" }), "2026-07-04")).toBe("neglected");
  });

  it("treats endDate equal to today as active", () => {
    const project = projectWith({ status: "In Progress", endDate: "2026-07-04" });

    expect(deriveDisruption(project, "2026-07-04")).toBe("active");
    expect(daysOverdue(project, "2026-07-04")).toBe(0);
  });

  it("treats a null In Progress endDate as active", () => {
    const project = projectWith({ status: "In Progress", endDate: null });

    expect(deriveDisruption(project, "2026-07-04")).toBe("active");
    expect(daysOverdue(project, "2026-07-04")).toBe(0);
  });

  it("marks In Progress projects before today as overdue", () => {
    const project = projectWith({ status: "In Progress", endDate: "2026-07-01" });

    expect(deriveDisruption(project, "2026-07-04")).toBe("overdue");
    expect(daysOverdue(project, "2026-07-04")).toBe(3);
  });

  it("marks past-end In Progress roads with PQC 100 as awaiting closeout", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(100),
    });

    expect(deriveDisruption(project, "2026-07-04")).toBe("awaiting_closeout");
    expect(daysOverdue(project, "2026-07-04")).toBe(0);
  });

  it("keeps past-end In Progress roads with only a PQC completion date as overdue", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(75, "2026-07-02"),
    });

    expect(deriveDisruption(project, "2026-07-04")).toBe("overdue");
    expect(daysOverdue(project, "2026-07-04")).toBe(3);
    expect(bmcConflictingEvidenceLabels(project, "2026-07-04")).toEqual(["a PQC completion date"]);
  });

  it("keeps past-end In Progress roads with only a BMC completion photo as overdue", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      imagePath: "LocationCompletedRoads/photo-only-closeout.jpg",
      timeline: inProgressTimeline(75),
    });

    expect(deriveDisruption(project, "2026-07-04")).toBe("overdue");
    expect(daysOverdue(project, "2026-07-04")).toBe(3);
    expect(bmcConflictingEvidenceLabels(project, "2026-07-04")).toEqual(["a completion photo"]);
  });

  it("accepts a past PQC completion date corroborated by near-complete or absent progress", () => {
    const corroborated = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(96, "2026-07-02"),
    });
    const noPqcData = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(null, "2026-07-02"),
    });

    expect(deriveDisruption(corroborated, "2026-07-04")).toBe("awaiting_closeout");
    expect(deriveDisruption(noPqcData, "2026-07-04")).toBe("awaiting_closeout");
    expect(bmcCompletionEvidenceLabels(corroborated, "2026-07-04")).toEqual([
      "recorded PQC completion date",
    ]);
  });

  it("rejects a future PQC completion date as completion evidence", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(null, "2026-08-15"),
    });

    expect(deriveDisruption(project, "2026-07-04")).toBe("overdue");
    expect(bmcConflictingEvidenceLabels(project, "2026-07-04")).toEqual(["a PQC completion date"]);
  });

  it("reports no conflicting evidence once PQC is 100", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      imagePath: "LocationCompletedRoads/finished.jpg",
      timeline: inProgressTimeline(100),
    });

    expect(bmcConflictingEvidenceLabels(project, "2026-07-04")).toEqual([]);
  });

  it("keeps past-end In Progress roads with PQC below 100 or missing as overdue", () => {
    const partialPqc = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(99.9),
    });
    const missingPqc = projectWith({
      status: "In Progress",
      endDate: "2026-07-01",
      timeline: inProgressTimeline(null),
    });

    expect(deriveDisruption(partialPqc, "2026-07-04")).toBe("overdue");
    expect(daysOverdue(partialPqc, "2026-07-04")).toBe(3);
    expect(deriveDisruption(missingPqc, "2026-07-04")).toBe("overdue");
    expect(daysOverdue(missingPqc, "2026-07-04")).toBe(3);
  });

  it("keeps future-end In Progress roads active even when completion evidence exists", () => {
    const projects = [
      projectWith({
        status: "In Progress",
        endDate: "2026-07-05",
        timeline: inProgressTimeline(100),
      }),
      projectWith({
        status: "In Progress",
        endDate: "2026-07-05",
        timeline: inProgressTimeline(75, "2026-07-02"),
      }),
      projectWith({
        status: "In Progress",
        endDate: "2026-07-05",
        imagePath: "LocationCompletedRoads/photo-only-closeout.jpg",
        timeline: inProgressTimeline(75),
      }),
    ];

    for (const project of projects) {
      expect(deriveDisruption(project, "2026-07-04")).toBe("active");
      expect(daysOverdue(project, "2026-07-04")).toBe(0);
    }
  });
});

describe("monsoonDeadline", () => {
  it("returns the BMC monsoon deadline date for a year", () => {
    expect(monsoonDeadline(2026)).toBe("2026-05-31");
  });
});

describe("missedMonsoonDeadline", () => {
  it("treats an In Progress road ending exactly May 31 as missed after the deadline", () => {
    const project = projectWith({ status: "In Progress", endDate: "2026-05-31" });

    expect(missedMonsoonDeadline(project, "2026-06-01")).toBe(true);
  });

  it("does not mark a road before or on the May 31 deadline", () => {
    const project = projectWith({ status: "In Progress", endDate: "2026-05-31" });

    expect(missedMonsoonDeadline(project, "2026-05-30")).toBe(false);
    expect(missedMonsoonDeadline(project, "2026-05-31")).toBe(false);
  });

  it("does not mark In Progress roads with a null end date", () => {
    const project = projectWith({ status: "In Progress", endDate: null });

    expect(missedMonsoonDeadline(project, "2026-06-01")).toBe(false);
  });

  it("does not mark roads planned after the monsoon deadline or not In Progress", () => {
    expect(
      missedMonsoonDeadline(projectWith({ status: "In Progress", endDate: "2026-06-01" }), "2026-06-02")
    ).toBe(false);
    expect(
      missedMonsoonDeadline(projectWith({ status: "Completed", endDate: "2026-05-31" }), "2026-06-01")
    ).toBe(false);
  });

  it("does not mark awaiting-closeout roads as missed monsoon delay", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-05-31",
      timeline: inProgressTimeline(100),
    });

    expect(missedMonsoonDeadline(project, "2026-06-01")).toBe(false);
  });

  it("marks photo-only roads as missed monsoon delay since photos are not evidence", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-05-31",
      imagePath: "LocationCompletedRoads/photo-only-closeout.jpg",
      timeline: inProgressTimeline(75),
    });

    expect(missedMonsoonDeadline(project, "2026-06-01")).toBe(true);
  });

  it("marks equivalent PQC-below-100 roads as missed monsoon delay", () => {
    const project = projectWith({
      status: "In Progress",
      endDate: "2026-05-31",
      timeline: inProgressTimeline(99.9),
    });

    expect(missedMonsoonDeadline(project, "2026-06-01")).toBe(true);
  });
});

describe("todayIST", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses the Asia/Kolkata calendar date across a UTC boundary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T20:00:00.000Z"));

    expect(todayIST()).toBe("2026-01-02");
  });
});

describe("istDateOfInstant", () => {
  it("converts an instant to the Asia/Kolkata calendar date", () => {
    expect(istDateOfInstant("2026-01-01T18:29:59.999Z")).toBe("2026-01-01");
    expect(istDateOfInstant("2026-01-01T18:30:00.000Z")).toBe("2026-01-02");
  });

  it("throws for invalid instants", () => {
    expect(() => istDateOfInstant("not-a-date")).toThrow("Invalid ISO instant");
  });
});

describe("hasBmcDateConflict", () => {
  it("flags physical-work statuses with future start dates", () => {
    const completed = projectWith({ status: "Completed", startDate: "2026-10-01", endDate: "2027-05-31" });
    const inProgress = projectWith({ status: "In Progress", startDate: "2026-10-01", endDate: "2027-05-31" });
    const notStarted = projectWith({ status: "Not Started", startDate: "2026-10-01", endDate: "2027-05-31" });

    expect(hasBmcDateConflict(completed, "2026-07-11")).toBe(true);
    expect(hasBmcDateConflict(inProgress, "2026-07-11")).toBe(true);
    expect(hasBmcDateConflict(notStarted, "2026-07-11")).toBe(false);
  });

  it("flags start dates after end dates regardless of status", () => {
    const project = projectWith({ status: "Completed", startDate: "2026-11-01", endDate: "2026-05-30" });

    expect(hasBmcDateConflict(project, "2026-07-11")).toBe(true);
  });

  it("quarantines only Completed conflicted records from stats", () => {
    const completed = projectWith({ status: "Completed", startDate: "2026-10-01", endDate: "2027-05-31" });
    const inProgress = projectWith({ status: "In Progress", startDate: "2026-10-01", endDate: "2027-05-31" });
    const consistent = projectWith({ status: "Completed", startDate: "2026-01-01", endDate: "2026-06-30" });

    expect(isQuarantinedFromStats(completed, "2026-07-11")).toBe(true);
    expect(isQuarantinedFromStats(inProgress, "2026-07-11")).toBe(false);
    expect(isQuarantinedFromStats(consistent, "2026-07-11")).toBe(false);
  });
});
