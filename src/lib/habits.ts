/**
 * Daily study habit helpers: daily XP goal, streaks with a rest day,
 * levels and milestones. Pure functions, safe to import on client and server.
 *
 * Design notes (habit-forming without dark patterns):
 * - The daily goal is small (about 15 minutes) so it is easy to hit.
 * - One missed day never resets a streak. Two in a row do, and the copy
 *   invites the learner back instead of blaming them.
 * - Levels and milestones only go up; nothing is taken away.
 */

export const DAILY_GOAL_XP = 30;

const DAY_MS = 86_400_000;

export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Whole UTC days between two dates (b - a). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((Date.parse(dayKey(b)) - Date.parse(dayKey(a))) / DAY_MS);
}

/**
 * The streak to show today. Stored streaks are only updated on activity, so a
 * learner who stopped a week ago would otherwise still see their old number.
 */
export function currentStreak(streak: number, lastActiveAt: Date | null, now = new Date()) {
  if (!lastActiveAt) return { days: 0, studiedToday: false, restDayUsed: false };
  const gap = daysBetween(lastActiveAt, now);
  if (gap <= 0) return { days: streak, studiedToday: true, restDayUsed: false };
  if (gap === 1) return { days: streak, studiedToday: false, restDayUsed: false };
  if (gap === 2) return { days: streak, studiedToday: false, restDayUsed: true };
  return { days: 0, studiedToday: false, restDayUsed: false };
}

/** New stored streak after studying now. One rest day keeps the streak alive. */
export function nextStreak(streak: number, lastActiveAt: Date | null, now = new Date()): number {
  if (!lastActiveAt) return 1;
  const gap = daysBetween(lastActiveAt, now);
  if (gap <= 0) return Math.max(1, streak);
  if (gap <= 2) return streak + 1;
  return 1;
}

/** XP needed to reach a level: 0, 100, 300, 600, 1000, 1500, ... */
export function levelThreshold(level: number): number {
  return 50 * (level - 1) * level;
}

export function levelFor(xp: number) {
  let level = 1;
  while (xp >= levelThreshold(level + 1)) level++;
  const floor = levelThreshold(level);
  const ceil = levelThreshold(level + 1);
  return { level, into: xp - floor, span: ceil - floor, toNext: ceil - xp };
}

export type MilestoneId =
  | "first_plan"
  | "first_mastered"
  | "five_mastered"
  | "plan_complete"
  | "perfect_quiz"
  | "first_deck"
  | "streak_3"
  | "streak_7"
  | "streak_30"
  | "level_5";

export const MILESTONES: { id: MilestoneId; title: string; desc: string }[] = [
  { id: "first_plan", title: "First plan", desc: "Turned a goal into a study plan" },
  { id: "first_mastered", title: "First topic mastered", desc: "Passed a topic quiz at 75% or more" },
  { id: "five_mastered", title: "Five topics mastered", desc: "Real, measured progress" },
  { id: "plan_complete", title: "Plan complete", desc: "Mastered every topic in a plan" },
  { id: "perfect_quiz", title: "Full marks", desc: "Every answer right on a quiz" },
  { id: "first_deck", title: "First deck", desc: "Made a flashcard deck" },
  { id: "streak_3", title: "3-day streak", desc: "Three study days in a row" },
  { id: "streak_7", title: "7-day streak", desc: "A full week of study" },
  { id: "streak_30", title: "30-day streak", desc: "A month-long habit" },
  { id: "level_5", title: "Level 5", desc: "1,000 XP earned" },
];

export type Reward = {
  xp: number;
  totalXp: number;
  todayXp: number;
  goalReachedNow: boolean;
  streak: number;
  level: number;
  levelUp: boolean;
};
