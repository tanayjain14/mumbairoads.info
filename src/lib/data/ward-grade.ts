export type WardLetterGrade = "A" | "B" | "C" | "D" | "F";

export interface WardGradeInput {
  active_count: number;
  completed_count: number;
  awaiting_closeout_count: number;
  neglected_count: number;
  overdue_count: number;
  total_projects: number;
}

export interface WardGradeResult {
  grade: WardLetterGrade | null;
  score: number;
  totalProjects: number;
}

export const WARD_GRADE_RULE =
  "score = overdue*2 + Not Started, divided by active+Awaiting closeout+overdue+Not Started+completed count; A <5%, B <12%, C <25%, D <40%, F >=40%; fewer than 3 non-deleted projects is not enough data.";

/**
 * Ward grades intentionally penalize late roads twice as much as not-started roads.
 * The score denominator is active, awaiting-closeout, overdue, neglected, and
 * completed work; total non-deleted projects only controls the sparse-data cutoff.
 */
export function wardGrade(input: WardGradeInput): WardGradeResult {
  const totalProjects = input.total_projects;
  const gradeableProjects =
    input.active_count +
    input.awaiting_closeout_count +
    input.completed_count +
    input.neglected_count +
    input.overdue_count;
  if (totalProjects < 3 || gradeableProjects === 0) {
    return { grade: null, score: 0, totalProjects };
  }

  const score = (input.overdue_count * 2 + input.neglected_count) / gradeableProjects;

  if (score < 0.05) return { grade: "A", score, totalProjects };
  if (score < 0.12) return { grade: "B", score, totalProjects };
  if (score < 0.25) return { grade: "C", score, totalProjects };
  if (score < 0.4) return { grade: "D", score, totalProjects };
  return { grade: "F", score, totalProjects };
}
