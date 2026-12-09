"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Flame,
  Layers,
  ListChecks,
  Lock,
  RefreshCw,
  Repeat,
  Sparkles,
  Target,
} from "lucide-react";

type QueueItem = {
  kind: "review" | "cards" | "reteach" | "learn" | "quiz" | "start";
  title: string;
  detail: string;
  plan?: string;
  href: string;
  minutes: number;
};

type Progress = {
  signedIn: boolean;
  name?: string;
  xp: number;
  level: { level: number; into: number; span: number; toNext: number };
  streak: number;
  studiedToday: boolean;
  restDayUsed: boolean;
  goal: { target: number; today: number };
  week: { date: string; xp: number; active: boolean }[];
  queue: QueueItem[];
  plans: { id: string; goal: string; topics: number; mastered: number }[];
  milestones: { id: string; title: string; desc: string; earned: boolean }[];
  counts: { chats: number; quizzes: number; decks: number; dueCards: number };
  today: { chatMessages: number; quizzes: number; decks: number; solves: number };
  limits: { chatMessages: number; quizzes: number; decks: number; solves: number };
  recentAttempts: { topic: string; score: number; total: number; at: string }[];
  learning: {
    topics: number;
    mastered: number;
    avgMastery: number | null;
    gaps: { planId: string; topicId: string; title: string; goal: string; mastery: number; weakConcepts: string[] }[];
    reviewsDue: { planId: string; topicId: string; title: string; goal: string }[];
  };
};

const KIND: Record<QueueItem["kind"], { label: string; cta: string; icon: typeof BookOpen }> = {
  review: { label: "Review", cta: "Start review", icon: RefreshCw },
  cards: { label: "Flashcards", cta: "Review cards", icon: Layers },
  reteach: { label: "Close a gap", cta: "Revisit topic", icon: Repeat },
  quiz: { label: "Check understanding", cta: "Take the quiz", icon: ListChecks },
  learn: { label: "New topic", cta: "Start lesson", icon: BookOpen },
  start: { label: "Get started", cta: "Create a plan", icon: Target },
};

const SEEN_KEY = "st_seen_milestones";

function greeting(name?: string) {
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name.split(" ")[0]}` : part;
}

function streakLine(d: Progress) {
  if (d.studiedToday) {
    return d.streak > 1
      ? `Day ${d.streak} of your streak is done. Come back tomorrow to keep it going.`
      : "Today counts. Come back tomorrow to start a streak.";
  }
  if (d.streak > 0 && d.restDayUsed) {
    return `You took yesterday off, and that's fine. Study today and your ${d.streak}-day streak carries on.`;
  }
  if (d.streak > 0) return `One short session today makes it ${d.streak + 1} days in a row.`;
  if (d.xp > 0) return "Fresh start today. One short session begins a new streak.";
  return "A little every day beats a lot once a week. Here's where to begin.";
}

function GoalRing({ value, target }: { value: number; target: number }) {
  const pct = Math.min(1, value / target);
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0 -rotate-90" aria-hidden>
      <circle cx="40" cy="40" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke={pct >= 1 ? "var(--color-mint)" : "var(--color-brand)"}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        className="transition-[stroke-dashoffset] duration-700"
      />
    </svg>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [newMilestones, setNewMilestones] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/progress")
      .then((r) => r.json())
      .then((d: Progress) => {
        setData(d);
        if (d.signedIn) {
          // Milestones are celebrated once, the first time they show up here.
          const seen: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null") ?? [];
          const earned = d.milestones.filter((m) => m.earned).map((m) => m.id);
          const fresh = localStorage.getItem(SEEN_KEY) === null ? [] : earned.filter((id) => !seen.includes(id));
          localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(new Set([...seen, ...earned]))));
          setNewMilestones(fresh);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="pt-24 text-center text-sm text-slate-500">Getting today ready…</div>;
  }

  if (!data?.signedIn) {
    return (
      <div className="card mx-auto mt-20 max-w-md p-8 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Sign in to see your day</h1>
        <p className="mt-2 text-slate-600">
          Your plan for today, your streak and everything you&apos;ve mastered live in your account.
        </p>
      </div>
    );
  }

  const [first, ...rest] = data.queue;
  const goalMet = data.goal.today >= data.goal.target;
  const earnedCount = data.milestones.filter((m) => m.earned).length;
  const fresh = data.milestones.filter((m) => newMilestones.includes(m.id));
  const totalMinutes = data.queue.reduce((n, q) => n + q.minutes, 0);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col gap-4 border-b border-line pt-10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow">Today</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{greeting(data.name)}</h1>
          <p className="mt-2 max-w-2xl text-slate-600">{streakLine(data)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 font-medium">
            <Flame className={`h-4 w-4 ${data.studiedToday ? "text-sunny" : "text-slate-400"}`} aria-hidden />
            <span className="tabular-nums">{data.streak}</span>
            <span className="text-slate-500">day streak</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 font-medium">
            <Award className="h-4 w-4 text-brand" aria-hidden />
            Level <span className="tabular-nums">{data.level.level}</span>
          </span>
        </div>
      </div>

      {fresh.length > 0 && (
        <div className="animate-pop mt-6 flex items-start gap-3 rounded-lg border border-mint/25 bg-mint/5 px-4 py-3 text-sm">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-mint" aria-hidden />
          <div>
            <span className="font-semibold text-ink">
              Milestone reached: {fresh.map((m) => m.title).join(", ")}.
            </span>{" "}
            <span className="text-slate-600">{fresh[0].desc}. Nicely done.</span>
          </div>
        </div>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <section className="card overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-line px-5 py-4">
            <h2 className="font-semibold">Up next</h2>
            {data.queue.length > 1 && (
              <span className="text-sm text-slate-500">
                {data.queue.length} steps · about {totalMinutes} min
              </span>
            )}
          </div>
          {first ? (
            <>
              <div className="p-6">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  {(() => {
                    const Icon = KIND[first.kind].icon;
                    return <Icon className="h-4 w-4 text-brand" aria-hidden />;
                  })()}
                  <span className="uppercase tracking-wide">{KIND[first.kind].label}</span>
                  <span aria-hidden>·</span>
                  <span>about {first.minutes} min</span>
                </div>
                <h3 className="mt-2 text-xl font-semibold tracking-tight">{first.title}</h3>
                <p className="mt-1 text-slate-600">{first.detail}</p>
                {first.plan && <p className="mt-1 truncate text-sm text-slate-500">{first.plan}</p>}
                <Link
                  href={first.href}
                  className="btn-primary mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                >
                  {KIND[first.kind].cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              {rest.length > 0 && (
                <ul className="divide-y divide-line border-t border-line bg-slate-50/60">
                  {rest.map((q) => {
                    const Icon = KIND[q.kind].icon;
                    return (
                      <li key={q.href}>
                        <Link href={q.href} className="group flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                          <Icon className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{q.title}</div>
                            <div className="truncate text-xs text-slate-500">
                              {KIND[q.kind].label}
                              {q.plan ? ` · ${q.plan}` : ""}
                            </div>
                          </div>
                          <span className="shrink-0 text-xs tabular-nums text-slate-500">{q.minutes} min</span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-500" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <div className="p-6">
              <div className="flex items-center gap-2 text-sm font-medium text-mint">
                <Check className="h-4 w-4" aria-hidden /> You&apos;re all caught up
              </div>
              <p className="mt-2 text-slate-600">
                Every topic is mastered and nothing is due for review. Start a new plan, or make a deck to keep things fresh.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/plan" className="btn-primary px-4 py-2 text-sm">New plan</Link>
                <Link href="/flashcards" className="btn-secondary px-4 py-2 text-sm">Make a deck</Link>
              </div>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex items-center gap-4">
              <div className="relative">
                <GoalRing value={data.goal.today} target={data.goal.target} />
                <span className="absolute inset-0 flex items-center justify-center">
                  {goalMet ? (
                    <Check className="h-6 w-6 text-mint" aria-hidden />
                  ) : (
                    <span className="text-sm font-semibold tabular-nums">
                      {Math.round((data.goal.today / data.goal.target) * 100)}%
                    </span>
                  )}
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="font-semibold">Daily goal</h2>
                <p className="text-sm tabular-nums text-slate-600">
                  {Math.min(data.goal.today, data.goal.target)} of {data.goal.target} XP
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {goalMet
                    ? "Done for today. Anything more is a bonus."
                    : data.goal.today === 0
                      ? "About 15 minutes: one lesson and a quiz gets you there."
                      : `${data.goal.target - data.goal.today} XP to go. A quiz or a few flashcards will do it.`}
                </p>
              </div>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">This week</span>
                <span className="text-xs text-slate-500">
                  {data.week.filter((d) => d.active).length} of 7 days
                </span>
              </div>
              <ol className="mt-3 grid grid-cols-7 gap-1.5">
                {data.week.map((d, i) => {
                  const isToday = i === data.week.length - 1;
                  const label = new Date(d.date + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "narrow" });
                  return (
                    <li key={d.date} className="flex flex-col items-center gap-1">
                      <span
                        title={d.date}
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                          d.active
                            ? "bg-brand text-white"
                            : isToday
                              ? "border border-dashed border-brand/60 text-brand"
                              : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {d.active ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                      </span>
                      <span className={`text-[11px] ${isToday ? "font-semibold text-ink" : "text-slate-500"}`}>{label}</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-3 text-xs text-slate-500">Rest days are fine. Missing one day never resets your streak.</p>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">Level {data.level.level}</span>
                <span className="text-xs tabular-nums text-slate-500">{data.level.toNext} XP to level {data.level.level + 1}</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-brand transition-[width] duration-700"
                  style={{ width: `${(data.level.into / data.level.span) * 100}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs tabular-nums text-slate-500">{data.xp.toLocaleString()} XP earned in total</p>
            </div>
          </section>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <section className="card">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-semibold">Mastery</h2>
            <p className="text-sm text-slate-500">Measured by topic quizzes, not time spent.</p>
          </div>
          {data.plans.length === 0 ? (
            <div className="px-5 py-8 text-sm text-slate-600">
              Mastery shows up here once you have a plan.{" "}
              <Link href="/plan" className="font-medium text-brand hover:underline">
                Create one from your goal
              </Link>
              .
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {data.plans.map((p) => (
                <li key={p.id}>
                  <Link href={`/plan/${p.id}`} className="block px-5 py-3.5 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{p.goal}</span>
                      <span className="shrink-0 tabular-nums text-slate-500">
                        {p.mastered}/{p.topics} topics
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-mint"
                        style={{ width: `${p.topics ? (p.mastered / p.topics) * 100 : 0}%` }}
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {data.learning.gaps.length > 0 && (
            <div className="border-t border-line px-5 py-4">
              <h3 className="text-sm font-semibold">Worth another look</h3>
              <ul className="mt-2 space-y-2">
                {data.learning.gaps.map((g) => (
                  <li key={g.topicId} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <Link
                        href={`/plan/${g.planId}/topic/${g.topicId}?mode=reteach`}
                        className="truncate font-medium hover:text-brand"
                      >
                        {g.title}
                      </Link>
                      <div className="truncate text-xs text-slate-500">
                        {g.weakConcepts.length ? g.weakConcepts.join(" · ") : g.goal}
                      </div>
                    </div>
                    <span className="shrink-0 tabular-nums text-sunny">{Math.round(g.mastery * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card">
          <div className="flex items-baseline justify-between border-b border-line px-5 py-4">
            <h2 className="font-semibold">Milestones</h2>
            <span className="text-sm tabular-nums text-slate-500">
              {earnedCount} of {data.milestones.length}
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-px bg-line">
            {data.milestones.map((m) => (
              <li
                key={m.id}
                className={`bg-white px-4 py-3 ${newMilestones.includes(m.id) ? "bg-mint/5" : ""}`}
                title={m.desc}
              >
                <div className="flex items-center gap-1.5">
                  {m.earned ? (
                    <Award className="h-4 w-4 shrink-0 text-brand" aria-hidden />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden />
                  )}
                  <span className={`text-sm font-medium ${m.earned ? "" : "text-slate-400"}`}>{m.title}</span>
                </div>
                <div className={`mt-0.5 text-xs ${m.earned ? "text-slate-500" : "text-slate-400"}`}>{m.desc}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <section className="card">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-semibold">Recent quizzes</h2>
          </div>
          {data.recentAttempts.length === 0 ? (
            <div className="px-5 py-8 text-sm text-slate-600">
              Your scores will show up here.{" "}
              <Link href="/quiz" className="font-medium text-brand hover:underline">
                Try a 5-question quiz
              </Link>{" "}
              on anything you&apos;re studying.
            </div>
          ) : (
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col />
                <col className="w-28" />
                <col className="w-16" />
              </colgroup>
              <tbody className="divide-y divide-line">
                {data.recentAttempts.map((a, i) => (
                  <tr key={i}>
                    <td className="truncate px-5 py-3">{a.topic}</td>
                    <td className="py-3 text-right text-slate-500">{new Date(a.at).toLocaleDateString()}</td>
                    <td
                      className={`px-5 py-3 text-right font-medium tabular-nums ${
                        a.score / a.total >= 0.7 ? "text-mint" : "text-sunny"
                      }`}
                    >
                      {a.score}/{a.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Today&apos;s allowance</h2>
          <p className="text-xs text-slate-500">Resets at midnight UTC.</p>
          <dl className="mt-3 space-y-2 text-sm">
            {[
              { label: "Tutor messages", used: data.today.chatMessages, max: data.limits.chatMessages },
              { label: "Photo solves", used: data.today.solves, max: data.limits.solves },
              { label: "Practice quizzes", used: data.today.quizzes, max: data.limits.quizzes },
              { label: "Flashcard decks", used: data.today.decks, max: data.limits.decks },
            ].map((r) => (
              <div key={r.label} className="flex justify-between">
                <dt className="text-slate-600">{r.label}</dt>
                <dd className="tabular-nums text-slate-500">
                  {Math.max(0, r.max - r.used)} left
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
