/**
 * Learner Profiling agent.
 * Builds the learner profile the planner works from, using only what the
 * learner stated (goal, level, time, deadline, style, syllabus) plus their
 * own quiz history when it exists. It never infers knowledge the learner did
 * not state.
 */
export type LearnerProfile = {
  goal: string;
  level: string;
  style: string;
  hoursPerWeek: number;
  weeksAvailable: number | null;
  totalHours: number | null;
  budget: string;
  hasSyllabus: boolean;
  syllabusChars: number;
  syllabusDocuments: string[];
};

const WEEK = 7 * 86_400_000;

export function buildProfile(input: {
  goal: string;
  level: string;
  hoursPerWeek: number;
  targetDate: Date | null;
  style: string;
  syllabus?: string;
  syllabusDocuments?: { title: string; pages: string[] }[];
  now?: Date;
}): LearnerProfile {
  const now = input.now ?? new Date();
  const weeks = input.targetDate ? Math.max(1, Math.round((input.targetDate.getTime() - now.getTime()) / WEEK)) : null;
  const totalHours = weeks ? weeks * input.hoursPerWeek : null;
  return {
    goal: input.goal.trim(),
    level: input.level,
    style: input.style,
    hoursPerWeek: input.hoursPerWeek,
    weeksAvailable: weeks,
    totalHours,
    budget: weeks
      ? `${weeks} weeks × ${input.hoursPerWeek} h/week ≈ ${totalHours} hours`
      : `${input.hoursPerWeek} h/week, no fixed deadline`,
    hasSyllabus: Boolean(input.syllabus?.trim()) || (input.syllabusDocuments?.length ?? 0) > 0,
    syllabusChars:
      (input.syllabus?.trim().length ?? 0) +
      (input.syllabusDocuments ?? []).reduce((n, d) => n + d.pages.reduce((m, p) => m + p.length, 0), 0),
    syllabusDocuments: (input.syllabusDocuments ?? []).map((d) => d.title),
  };
}
