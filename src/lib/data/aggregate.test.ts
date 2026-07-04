import { describe, expect, it } from "vitest";
import { computeDossiers, computeStats } from "./aggregate";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import tendersFixtureJson from "./fixtures/tenders.fixture.json";
import type { Project, TendersFile } from "./types";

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

describe("computeStats", () => {
  it("excludes Deleted projects from default stats while source data still contains them", () => {
    expect(projectsFixture.some((project) => project.status === "Deleted")).toBe(true);

    const stats = computeStats(projectsFixture, today);

    expect(stats.total_projects).toBe(9);
    expect(stats.completed_count).toBe(6);
    expect(stats.neglected_count).toBe(1);
    expect(stats.active_count).toBe(0);
    expect(stats.overdue_count).toBe(0);
  });

  it("keeps geometry-less projects in stats and tables", () => {
    const stats = computeStats(projectsFixture, today);
    const nonDeletedWithGeometry = projectsFixture.filter(
      (project) => project.status !== "Deleted" && project.hasGeometry
    );

    expect(nonDeletedWithGeometry).toHaveLength(4);
    expect(stats.total_projects).toBe(9);
    expect(stats.total_disrupted_km).toBe(0.045);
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
      projectWith("deleted-road", {
        status: "Deleted",
        endDate: "2026-07-01",
        lengthM: 999,
      }),
    ];

    expect(computeStats(projects, today)).toEqual({
      total_projects: 2,
      overdue_count: 1,
      neglected_count: 0,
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
      efficiency_score: 100,
      wards: ["A", "H/E"],
      linked_tenders_count: 1,
      total_tender_value: 18500000,
    });
  });

  it("does not collapse duplicate road names with different contractors and work codes", () => {
    const dossiers = computeDossiers(projectsFixture, tendersFixture.tenders, today);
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
        ward: "A",
      }),
      projectWith("active-road", {
        contractor: "M/s Late Builder",
        status: "In Progress",
        endDate: "2026-07-04",
        ward: "B",
      }),
    ];

    const [dossier] = computeDossiers(projects, [], today);

    expect(dossier).toMatchObject({
      name: "M/s Late Builder",
      total_projects: 2,
      in_progress_projects: 2,
      overdue_projects: 1,
      avg_days_overdue: 3,
      wards: ["A", "B"],
    });
  });
});
