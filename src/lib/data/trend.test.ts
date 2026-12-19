import { describe, expect, it } from "vitest";
import projects from "./fixtures/projects.fixture.json";
import { recordSnapshot, weeklyTrend, formatChange } from "./trend";
import type { Project } from "./types";

const road: Project = {
  ...(projects[0] as Project),
  status: "In Progress",
  endDate: "2026-11-21",
  lengthM: 1040,
  timeline: undefined,
};

describe("City snapshots", () => {
  it("uses each observation's IST date and replaces earlier checks on the same day", () => {
    let history = recordSnapshot([], [road], "2026-11-20T19:00:00Z");
    history = recordSnapshot(history, [road, { ...road, status: "Deleted" }], "2026-11-21T12:01:00Z");
    history = recordSnapshot(
      history,
      [road, { ...road, status: "Completed", startDate: "2027-05-01" }],
      "2026-12-19T01:00:00Z",
    );
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({ date: "2026-11-21", projects: 1, overdue: 0 });
    expect(history[1]).toMatchObject({ date: "2026-12-19", projects: 1, overdue: 1, completed: 0 });
    const weeks = weeklyTrend(history, "2026-12-19");
    expect(weeks[5].sample).toBeUndefined();
    expect(formatChange(weeks, "overdue")).toBe("+1");
    expect(formatChange(weeks, "projects")).toBe("0");
  });

  it("subtracts listed length before rounding and never compares partial totals or substitutes nearby dates", () => {
    const then = recordSnapshot([], [road], "2026-11-21T00:00:00Z");
    const now = { ...road, lengthM: 1660 };
    const change = (rows: Project[], date: string) => weeklyTrend(recordSnapshot(then, rows, date), date);
    expect(formatChange(change([now], "2026-12-19"), "km")).toBe("+0.6 km");
    expect(formatChange(change([now, { ...road, lengthM: null }], "2026-12-19"), "km")).toBeNull();
    expect(formatChange(change([now], "2026-12-20"), "projects")).toBeNull();
    expect(formatChange(change([now], "2026-12-18"), "km")).toBeNull();
    expect(formatChange(weeklyTrend(then, "2026-12-19"), "overdue")).toBeNull();
  });
});
