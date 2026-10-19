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
      "\uFEFFroad_name,contractor_name,ward,status,disruption_status,days_overdue,start_date,end_date,length_m,width_m,not_started_past_deadline"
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

  it("prefixes formula-like cells before CSV quote wrapping", () => {
    const maliciousCells = [
      {
        roadName: '=HYPERLINK("https://example.test","open")',
        expectedCell: "\"'=HYPERLINK(\"\"https://example.test\"\",\"\"open\"\")\"",
      },
      { roadName: "+1", expectedCell: "'+1" },
      { roadName: "-foo", expectedCell: "'-foo" },
      { roadName: "@x", expectedCell: "'@x" },
      { roadName: "\tSUM(A1:A2)", expectedCell: "'\tSUM(A1:A2)" },
    ];

    for (const { roadName, expectedCell } of maliciousCells) {
      const project: Project = {
        ...projectsFixture[0],
        roadName,
      };

      const row = projectsToCsv([project], today).split("\n")[1];

      expect(row?.startsWith(`${expectedCell},`)).toBe(true);
    }
  });

  it("leaves normal names unchanged", () => {
    const project: Project = {
      ...projectsFixture[0],
      roadName: "Carter Road",
      contractorRaw: "Acme Infrastructure",
    };

    const row = projectsToCsv([project], today).split("\n")[1];

    expect(row?.startsWith("Carter Road,Acme Infrastructure,")).toBe(true);
  });

  it("applies the formula guard to other string fields", () => {
    const project: Project = {
      ...projectsFixture[0],
      roadName: "Carter Road",
      contractorRaw: "@contractor",
      ward: "-ward",
    };

    const row = projectsToCsv([project], today).split("\n")[1];

    expect(row?.startsWith("Carter Road,'@contractor,'-ward,")).toBe(true);
  });

  it("adds derived disruption display labels and days overdue columns", () => {
    const project: Project = {
      ...projectsFixture[0],
      status: "In Progress",
      endDate: "2026-07-01",
      imagePath: null,
      timeline: undefined,
    };

    const csv = projectsToCsv([project], today);

    expect(csv.split("\n")[1]).toContain(",In Progress,Overdue,3,");
  });

  it("exports Awaiting closeout with zero days overdue", () => {
    const project: Project = {
      ...projectsFixture[0],
      status: "In Progress",
      endDate: "2026-07-01",
      imagePath: null,
      timeline: {
        excavation: { plannedStart: null, plannedEnd: null },
        ducting: { plannedStart: null, plannedEnd: null },
        concreting: { plannedStart: null, plannedEnd: null },
        pqcPercentProgress: 100,
        pqcCompletedOn: null,
      },
    };

    const csv = projectsToCsv([project], today);

    expect(csv.split("\n")[1]).toContain(",In Progress,Awaiting closeout,0,");
  });

  it("exports Not Started for the internal neglected status", () => {
    const project: Project = {
      ...projectsFixture[0],
      status: "Not Started",
      startDate: null,
    };

    const csv = projectsToCsv([project], today);

    expect(csv.split("\n")[1]).toContain(",Not Started,Not Started,0,");
  });

  it("excludes Deleted projects while source data still includes them", () => {
    expect(projectsFixture.some((project) => project.status === "Deleted")).toBe(true);

    const csv = projectsToCsv(projectsFixture, today);

    expect(csv).not.toContain("G B Jukar");
  });
});
