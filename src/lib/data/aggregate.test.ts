import { describe, expect, it } from "vitest";
import { computeDossiers, computeStats } from "./aggregate";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import tendersFixtureJson from "./fixtures/tenders.fixture.json";
import type { Project, Tender, TendersFile } from "./types";

const today = "2026-07-04";
const projectsFixture = projectsFixtureJson as Project[];
const tendersFixture = tendersFixtureJson as TendersFile;

function projectWith(id: string, overrides: Partial<Project>): Project {
  return {
    ...projectsFixture[0],
    id,
    roadName: id,
    geometryIds: [],
    hasGeometry: false,
    ...overrides,
  };
}

function timelineWithPqc(pqcPercentProgress: number | null): Project["timeline"] {
  return {
    excavation: { plannedStart: null, plannedEnd: null },
    ducting: { plannedStart: null, plannedEnd: null },
    concreting: { plannedStart: null, plannedEnd: null },
    pqcPercentProgress,
    pqcCompletedOn: null,
  };
}

function tenderWith(id: string, overrides: Partial<Tender>): Tender {
  return {
    ...tendersFixture.tenders[0],
    id,
    filename: `${id}.pdf`,
    ...overrides,
  };
}

describe("computeStats", () => {
  it("excludes Deleted projects from default stats while source data still contains them", () => {
    expect(projectsFixture.some((project) => project.status === "Deleted")).toBe(true);

    const stats = computeStats(projectsFixture, today);

    expect(stats.total_projects).toBe(10);
    expect(stats.completed_count).toBe(6);
    expect(stats.neglected_count).toBe(1);
    expect(stats.active_count).toBe(1);
    expect(stats.overdue_count).toBe(0);
    expect(stats.awaiting_closeout_count).toBe(0);
  });

  it("keeps geometry-less projects in stats and tables", () => {
    const stats = computeStats(projectsFixture, today);
    const nonDeletedWithGeometry = projectsFixture.filter(
      (project) => project.status !== "Deleted" && project.hasGeometry
    );

    expect(nonDeletedWithGeometry).toHaveLength(5);
    expect(stats.total_projects).toBe(10);
    expect(stats.total_disrupted_km).toBe(0.38);
  });

  it("derives overdue counts and disrupted kilometers from live today", () => {
    const projects = [
      projectWith("late-road", {
        status: "In Progress",
        endDate: "2026-07-01",
        lengthM: 100,
      }),
      projectWith("active-road", {
        status: "In Progress",
        endDate: "2026-07-04",
        lengthM: 250,
      }),
      projectWith("closeout-road", {
        status: "In Progress",
        endDate: "2026-07-01",
        lengthM: 500,
        timeline: timelineWithPqc(100),
      }),
      projectWith("not-started-road", {
        status: "Not Started",
        endDate: "2026-07-01",
        lengthM: 750,
      }),
      projectWith("deleted-road", {
        status: "Deleted",
        endDate: "2026-07-01",
        lengthM: 999,
      }),
    ];

    expect(computeStats(projects, today)).toEqual({
      total_projects: 4,
      overdue_count: 1,
      awaiting_closeout_count: 1,
      neglected_count: 1,
      active_count: 1,
      completed_count: 0,
      total_disrupted_km: 0.35,
    });
  });
});

describe("computeDossiers", () => {
  it("groups by canonical contractor and not raw work-code suffixes", () => {
    const dossiers = computeDossiers(projectsFixture, tendersFixture.tenders, today);
    const ncc = dossiers.find((dossier) => dossier.name === "M/s NCC Ltd");

    expect(ncc).toMatchObject({
      total_projects: 2,
      completed_projects: 2,
      total_length_km: 0.69,
      delivered_km: 0.69,
      in_progress_km: 0,
      on_time_rate: 100,
      wards: ["A", "H/E"],
      linked_tenders_count: 1,
      total_tender_value: 18500000,
    });
    expect(ncc?.cost_per_km_rupees).toBeCloseTo(18500000 / 0.69, 5);
  });

  it("does not collapse duplicate road names with different contractors and work codes", () => {
    const postOfficeProjects = projectsFixture.filter((project) =>
      ["post-office-road-m-e-2026-02-25", "post-office-road-r-c-2025-02-01"].includes(project.id),
    );
    const dossiers = computeDossiers(postOfficeProjects, tendersFixture.tenders, today);
    const eagle = dossiers.find((dossier) => dossier.name === "M/s Eagle Infra India Pvt Ltd");
    const bscpl = dossiers.find((dossier) => dossier.name === "M/s BSCPL Infrastructure Ltd");

    expect(eagle?.total_projects).toBe(1);
    expect(bscpl?.total_projects).toBe(1);
    expect(eagle?.wards).toEqual(["M/E"]);
    expect(bscpl?.wards).toEqual(["R/C"]);
  });

  it("computes overdue project count and average days overdue", () => {
    const projects = [
      projectWith("late-road", {
        contractor: "M/s Late Builder",
        status: "In Progress",
        endDate: "2026-07-01",
        lengthM: 100,
        ward: "A",
      }),
      projectWith("active-road", {
        contractor: "M/s Late Builder",
        status: "In Progress",
        endDate: "2026-07-04",
        lengthM: 200,
        ward: "B",
      }),
      projectWith("closeout-road", {
        contractor: "M/s Late Builder",
        status: "In Progress",
        endDate: "2026-07-01",
        lengthM: 300,
        timeline: timelineWithPqc(100),
        ward: "C",
      }),
    ];

    const [dossier] = computeDossiers(projects, [], today);

    expect(dossier).toMatchObject({
      name: "M/s Late Builder",
      total_projects: 3,
      in_progress_projects: 3,
      delivered_km: 0,
      in_progress_km: 0.6,
      overdue_projects: 1,
      awaiting_closeout_projects: 1,
      avg_days_overdue: 3,
      wards: ["A", "B", "C"],
    });
  });

  it("computes on-time rate from completed and derived-overdue projects only", () => {
    const contractor = "M/s Due Work Builder";
    const projects = [
      projectWith("completed-a", {
        contractor,
        status: "Completed",
      }),
      projectWith("completed-b", {
        contractor,
        status: "Completed",
      }),
      projectWith("completed-c", {
        contractor,
        status: "Completed",
      }),
      projectWith("overdue-road", {
        contractor,
        status: "In Progress",
        endDate: "2026-07-01",
      }),
      projectWith("active-road", {
        contractor,
        status: "In Progress",
        endDate: "2026-07-04",
      }),
      projectWith("not-started-road", {
        contractor,
        status: "Not Started",
      }),
    ];

    const [dossier] = computeDossiers(projects, [], today);

    expect(dossier.on_time_rate).toBe(75);
  });

  it("sets on-time rate to null when a contractor has no completed or overdue work", () => {
    const contractor = "M/s Not Yet Due Builder";
    const projects = [
      projectWith("active-road", {
        contractor,
        status: "In Progress",
        endDate: "2026-07-04",
      }),
      projectWith("not-started-road", {
        contractor,
        status: "Not Started",
      }),
    ];

    const [dossier] = computeDossiers(projects, [], today);

    expect(dossier.on_time_rate).toBeNull();
  });

  it("excludes awaiting-closeout projects from both sides of on-time rate", () => {
    const contractor = "M/s Closeout Builder";
    const projects = [
      projectWith("completed-road", {
        contractor,
        status: "Completed",
      }),
      projectWith("closeout-road", {
        contractor,
        status: "In Progress",
        endDate: "2026-07-01",
        timeline: timelineWithPqc(100),
      }),
    ];

    const [dossier] = computeDossiers(projects, [], today);

    expect(dossier).toMatchObject({
      completed_projects: 1,
      awaiting_closeout_projects: 1,
      overdue_projects: 0,
      on_time_rate: 100,
    });
  });

  it("separates delivered and in-progress kilometers for multi-status contractors", () => {
    const contractor = "M/s Mixed Status Builder";
    const projects = [
      projectWith("delivered-road", {
        contractor,
        status: "Completed",
        lengthM: 1230,
      }),
      projectWith("active-road", {
        contractor,
        status: "In Progress",
        lengthM: 430,
      }),
      projectWith("queued-road", {
        contractor,
        status: "Not Started",
        lengthM: 990,
      }),
      projectWith("paused-road", {
        contractor,
        status: "On Hold",
        lengthM: 220,
      }),
    ];
    const tenders = [
      tenderWith("mixed-status-tender", {
        contractor,
        estimatedCostRupees: 2460000,
      }),
    ];

    const [dossier] = computeDossiers(projects, tenders, today);

    expect(dossier).toMatchObject({
      name: contractor,
      total_projects: 4,
      completed_projects: 1,
      in_progress_projects: 1,
      not_started_projects: 1,
      total_length_km: 2.87,
      delivered_km: 1.23,
      in_progress_km: 0.43,
      total_tender_value: 2460000,
      cost_per_km_rupees: 2000000,
    });
  });

  it("sets cost per kilometer to null when delivered kilometers are zero", () => {
    const contractor = "M/s Undelivered Builder";
    const projects = [
      projectWith("active-only-road", {
        contractor,
        status: "In Progress",
        lengthM: 1000,
      }),
    ];
    const tenders = [
      tenderWith("undelivered-tender", {
        contractor,
        estimatedCostRupees: 1000000,
      }),
    ];

    const [dossier] = computeDossiers(projects, tenders, today);

    expect(dossier).toMatchObject({
      delivered_km: 0,
      in_progress_km: 1,
      total_tender_value: 1000000,
      cost_per_km_rupees: null,
    });
  });

  it("sets cost per kilometer to null when linked tender value is zero", () => {
    const contractor = "M/s Zero Value Builder";
    const projects = [
      projectWith("delivered-zero-value-road", {
        contractor,
        status: "Completed",
        lengthM: 1000,
      }),
    ];
    const tenders = [
      tenderWith("zero-value-tender", {
        contractor,
        estimatedCostRupees: 0,
      }),
    ];

    const [dossier] = computeDossiers(projects, tenders, today);

    expect(dossier).toMatchObject({
      delivered_km: 1,
      in_progress_km: 0,
      linked_tenders_count: 1,
      total_tender_value: 0,
      cost_per_km_rupees: null,
    });
  });
});
