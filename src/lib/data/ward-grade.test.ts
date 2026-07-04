import { describe, expect, it } from "vitest";
import { wardGrade } from "./ward-grade";
import type { WardGradeInput } from "./ward-grade";

function counts(overrides: Partial<WardGradeInput>): WardGradeInput {
  return {
    active_count: 100,
    awaiting_closeout_count: 0,
    completed_count: 0,
    neglected_count: 0,
    overdue_count: 0,
    total_projects: 100,
    ...overrides,
  };
}

describe("wardGrade", () => {
  it("renders no grade for wards with fewer than three non-deleted projects", () => {
    expect(wardGrade(counts({ active_count: 2, total_projects: 2 }))).toEqual({
      grade: null,
      score: 0,
      totalProjects: 2,
    });
  });

  it("weights overdue projects twice and neglected projects once", () => {
    expect(wardGrade(counts({ active_count: 98, overdue_count: 1, neglected_count: 1 }))).toMatchObject({
      grade: "A",
      score: 0.03,
      totalProjects: 100,
    });
  });

  it("counts awaiting-closeout roads in the denominator but not the penalty numerator", () => {
    expect(
      wardGrade(counts({ active_count: 0, awaiting_closeout_count: 19, overdue_count: 1 }))
    ).toMatchObject({
      grade: "B",
      score: 0.1,
    });
  });

  it("uses the documented grade thresholds", () => {
    expect(wardGrade(counts({ active_count: 96, neglected_count: 4 })).grade).toBe("A");
    expect(wardGrade(counts({ active_count: 95, neglected_count: 5 })).grade).toBe("B");
    expect(wardGrade(counts({ active_count: 88, neglected_count: 12 })).grade).toBe("C");
    expect(wardGrade(counts({ active_count: 75, neglected_count: 25 })).grade).toBe("D");
    expect(wardGrade(counts({ active_count: 60, neglected_count: 40 })).grade).toBe("F");
  });
});
