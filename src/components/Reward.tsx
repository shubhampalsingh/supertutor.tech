import Link from "next/link";
import { ArrowRight, Award, Check, Flame, Plus } from "lucide-react";
import { DAILY_GOAL_XP, type Reward } from "@/lib/habits";

/** A quiet acknowledgement of what a study session earned, with the way back to Today. */
export function RewardNote({ reward, showToday = true }: { reward: Reward | null | undefined; showToday?: boolean }) {
  if (!reward) return null;
  const goalLeft = Math.max(0, DAILY_GOAL_XP - reward.todayXp);
  return (
    <div className="animate-pop flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-slate-50 px-4 py-3 text-sm">
      <span className="inline-flex items-center gap-1 font-semibold text-brand">
        <Plus className="h-3.5 w-3.5" aria-hidden />
        {reward.xp} XP
      </span>
      <span className="inline-flex items-center gap-1 text-slate-700">
        <Flame className="h-4 w-4 text-warning" aria-hidden />
        {reward.streak}-day streak
      </span>
      {reward.goalReachedNow ? (
        <span className="inline-flex items-center gap-1 font-medium text-success">
          <Check className="h-4 w-4" aria-hidden /> Daily goal reached
        </span>
      ) : goalLeft > 0 ? (
        <span className="text-slate-500">{goalLeft} XP to today&apos;s goal</span>
      ) : (
        <span className="text-slate-500">Daily goal done</span>
      )}
      {reward.levelUp && (
        <span className="inline-flex items-center gap-1 font-medium text-brand">
          <Award className="h-4 w-4" aria-hidden /> Level {reward.level}
        </span>
      )}
      {showToday && (
        <Link href="/dashboard" className="ml-auto inline-flex items-center gap-1 font-medium text-slate-600 hover:text-ink">
          What&apos;s next <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}
