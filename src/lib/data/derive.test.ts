import { describe, expect, it, afterEach, vi } from "vitest";
import { daysOverdue, deriveDisruption, istDateOfInstant, todayIST } from "./derive";
import projectsFixtureJson from "./fixtures/projects.fixture.json";
import type { Project } from "./types";

const projectsFixture = projectsFixtureJson as Project[];
const baseProject: Project = projectsFixture[0];

function projectWith(overrides: Partial<Project>): Project {
  return { ...baseProject, ...overrides };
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
