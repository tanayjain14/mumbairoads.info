import { describe, expect, it } from "vitest";
import { projectsToCsv } from "./csv";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import type { Project } from "./types";

const today = "2026-07-04";
const projectsFixture = projectsFixtureJson as Project[];

describe("projectsToCsv", () => {
  it("prefixes the export with a UTF-8 BOM and old export columns", () => {
    const csv = projectsToCsv(projectsFixture.slice(0, 1), today);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.split("\n")[0]).toBe(
      "\uFEFFroad_name,contractor_name,ward,status,disruption_status,days_overdue,start_date,end_date,length_m,width_m"
    );
  });

  it("quotes commas, quotes, and newlines", () => {
    const project: Project = {
      ...projectsFixture[0],
      roadName: "A \"Quoted\"\nRoad, East",
      contractorRaw: "M/s Example, \"Infra\" Ltd",
    };

    const csv = projectsToCsv([project], today);

    expect(csv).toContain("\"A \"\"Quoted\"\"\nRoad, East\"");
    expect(csv).toContain("\"M/s Example, \"\"Infra\"\" Ltd\"");
  });

  it("adds derived disruption and days overdue columns", () => {
    const project: Project = {
      ...projectsFixture[0],
      status: "In Progress",
      endDate: "2026-07-01",
    };

    const csv = projectsToCsv([project], today);

    expect(csv.split("\n")[1]).toContain(",In Progress,overdue,3,");
  });

  it("excludes Deleted projects while source data still includes them", () => {
    expect(projectsFixture.some((project) => project.status === "Deleted")).toBe(true);

    const csv = projectsToCsv(projectsFixture, today);

    expect(csv).not.toContain("G B Jukar");
  });
});
