"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, Check, Flame } from "lucide-react";
import { DAILY_GOAL_XP, type Reward } from "@/lib/habits";

/**
 * A quiet acknowledgement of what a study session earned, with the way back to Today.
 * The XP, streak and goal values rise in once and the goal bar fills from where it was
 * before this session, so the learner sees what the session added.
 */
export function RewardNote({ reward, showToday = true }: { reward: Reward | null | undefined; showToday?: boolean }) {
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (!reward) return null;
  const goalLeft = Math.max(0, DAILY_GOAL_XP - reward.todayXp);
  const before = Math.min(1, Math.max(0, reward.todayXp - reward.xp) / DAILY_GOAL_XP);
  const after = Math.min(1, reward.todayXp / DAILY_GOAL_XP);
  const goalDone = reward.todayXp >= DAILY_GOAL_XP;

  return (
    <div role="status" className="rounded-lg border border-line bg-slate-50 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="rise inline-flex items-baseline gap-0.5 font-semibold text-brand tabular-nums">
          +{reward.xp} XP
        </span>
        <span className="rise rise-delay-1 inline-flex items-center gap-1 text-slate-700">
          <Flame className="flame-warm h-4 w-4 text-warning" aria-hidden />
          <span className="tabular-nums">{`${reward.streak}-day streak`}</span>
        </span>
        {reward.goalReachedNow ? (
          <span className="rise rise-delay-2 inline-flex items-center gap-1 font-medium text-success">
            <Check className="draw-check h-4 w-4" strokeWidth={2.5} aria-hidden /> Daily goal reached
          </span>
        ) : goalLeft > 0 ? (
          <span className="rise rise-delay-2 text-slate-600">
            <span className="tabular-nums">{`${goalLeft} XP to today's goal`}</span>
          </span>
        ) : (
          <span className="rise rise-delay-2 text-slate-600">Daily goal done</span>
        )}
        {reward.levelUp && (
          <span className="rise rise-delay-3 inline-flex items-center gap-1 font-medium text-brand">
            <Award className="h-4 w-4" aria-hidden /> Level {reward.level}
          </span>
        )}
        {showToday && (
          <Link
            href="/dashboard"
            className="ml-auto inline-flex items-center gap-1 rounded-md font-medium text-slate-600 hover:text-ink"
          >
            What&apos;s next <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Today's XP goal"
        aria-valuemin={0}
        aria-valuemax={DAILY_GOAL_XP}
        aria-valuenow={Math.min(DAILY_GOAL_XP, reward.todayXp)}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`bar-fill h-full rounded-full ${goalDone ? "bg-success" : "bg-brand"}`}
          style={{ width: `${(filled ? after : before) * 100}%` }}
        />
      </div>
    </div>
  );
}
