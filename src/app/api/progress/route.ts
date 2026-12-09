import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LIMITS, todayUTC } from "@/lib/limits";
import { chooseNextStep } from "@/lib/agents/progress";
import { toTopicState } from "@/lib/plans";
import { DAILY_GOAL_XP, MILESTONES, currentStreak, dayKey, levelFor, type MilestoneId } from "@/lib/habits";

type QueueItem = {
  kind: "review" | "cards" | "reteach" | "learn" | "quiz" | "start";
  title: string;
  detail: string;
  plan?: string;
  href: string;
  minutes: number;
};

const STEP_MODE = { review: "quiz", reteach: "reteach", learn: "lesson", quiz: "quiz" } as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ signedIn: false });
  }
  const userId = session.user.id;

  const weekStart = dayKey(new Date(Date.now() - 6 * 86_400_000));
  const [user, usage, chatCount, quizCount, deckCount, dueCards, attempts, topics, plans, week, perfect] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.usageDay.findUnique({
        where: { userId_date: { userId, date: todayUTC() } },
      }),
      prisma.chatSession.count({ where: { userId } }),
      prisma.quiz.count({ where: { userId } }),
      prisma.deck.count({ where: { userId } }),
      prisma.card.count({
        where: { deck: { userId }, due: { lte: new Date() } },
      }),
      prisma.quizAttempt.findMany({
        where: { quiz: { userId } },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { quiz: { select: { topic: true } } },
      }),
      prisma.planTopic.findMany({
        where: { plan: { userId } },
        select: {
          id: true, title: true, status: true, mastery: true, attempts: true,
          weakConcepts: true, nextReviewAt: true, planId: true, plan: { select: { goal: true } },
        },
      }),
      prisma.learningPlan.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        include: { topics: true },
      }),
      prisma.usageDay.findMany({ where: { userId, date: { gte: weekStart } } }),
      prisma.quizAttempt.findFirst({
        where: { quiz: { userId }, score: { gt: 0 } },
        orderBy: { score: "desc" },
        select: { score: true, total: true },
      }),
    ]);

  const now = new Date();
  const gaps = topics
    .filter((t) => t.status === "revise" || (Array.isArray(t.weakConcepts) && t.weakConcepts.length > 0))
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 8)
    .map((t) => ({
      planId: t.planId, topicId: t.id, title: t.title, goal: t.plan.goal, mastery: t.mastery,
      weakConcepts: (t.weakConcepts as string[]).slice(0, 4),
    }));
  const reviewsDue = topics
    .filter((t) => t.status === "mastered" && t.nextReviewAt && t.nextReviewAt <= now)
    .map((t) => ({ planId: t.planId, topicId: t.id, title: t.title, goal: t.plan.goal }));
  const assessed = topics.filter((t) => t.attempts > 0);
  const masteredCount = topics.filter((t) => t.status === "mastered").length;

  // Today's queue: a short, ordered list of what to do. Reviews first (they
  // protect what's already learned), then due flashcards, then each plan's
  // next step from the Orchestrator.
  const queue: QueueItem[] = [];
  for (const p of plans) {
    // Up to two steps per plan: the Orchestrator's choice, then its choice
    // again with that topic set aside.
    let states = p.topics.map(toTopicState);
    for (let i = 0; i < 2; i++) {
      const step = chooseNextStep(states, now);
      if (step.kind === "done") break;
      const topic = p.topics.find((t) => t.id === step.topicId);
      queue.push({
        kind: step.kind,
        title: step.title,
        detail: step.reason,
        plan: p.goal,
        href: `/plan/${p.id}/topic/${step.topicId}?mode=${STEP_MODE[step.kind]}`,
        minutes: step.kind === "learn" ? Math.min(topic?.estMinutes ?? 20, 25) : step.kind === "reteach" ? 15 : 5,
      });
      states = states.filter((t) => t.id !== step.topicId);
    }
  }
  if (dueCards > 0) {
    queue.push({
      kind: "cards",
      title: `Review ${dueCards} flashcard${dueCards === 1 ? "" : "s"}`,
      detail: "Due today. Recalling them now is what moves them into long-term memory.",
      href: "/flashcards?review=due",
      minutes: Math.max(2, Math.ceil(dueCards * 0.4)),
    });
  }
  const rank = { review: 0, cards: 1, reteach: 2, quiz: 3, learn: 4, start: 5 } as const;
  queue.sort((a, b) => rank[a.kind] - rank[b.kind]);
  if (plans.length === 0) {
    queue.push({
      kind: "start",
      title: "Set your first goal",
      detail: "Tell SuperTutor what you're working towards. You'll get a topic-by-topic plan in about 30 seconds.",
      href: "/plan",
      minutes: 1,
    });
  }

  const streak = currentStreak(user?.streak ?? 0, user?.lastActiveAt ?? null, now);
  const xp = user?.xp ?? 0;
  const days = Array.from({ length: 7 }, (_, i) => dayKey(new Date(now.getTime() - (6 - i) * 86_400_000)));
  const weekRows = new Map(week.map((d) => [d.date, d]));
  const todayXp = weekRows.get(todayUTC())?.xp ?? 0;

  const earned = new Set<MilestoneId>();
  if (plans.length > 0) earned.add("first_plan");
  if (masteredCount >= 1) earned.add("first_mastered");
  if (masteredCount >= 5) earned.add("five_mastered");
  if (plans.some((p) => p.topics.length > 0 && p.topics.every((t) => t.status === "mastered"))) earned.add("plan_complete");
  if (perfect && perfect.score === perfect.total) earned.add("perfect_quiz");
  if (deckCount > 0) earned.add("first_deck");
  if (streak.days >= 3) earned.add("streak_3");
  if (streak.days >= 7) earned.add("streak_7");
  if (streak.days >= 30) earned.add("streak_30");
  if (levelFor(xp).level >= 5) earned.add("level_5");

  return Response.json({
    signedIn: true,
    name: user?.name,
    xp,
    level: levelFor(xp),
    streak: streak.days,
    studiedToday: streak.studiedToday,
    restDayUsed: streak.restDayUsed,
    goal: { target: DAILY_GOAL_XP, today: todayXp },
    week: days.map((d) => {
      const r = weekRows.get(d);
      const active = !!r && (r.xp > 0 || r.chatMessages + r.quizzes + r.decks + r.solves + r.plans + r.uploads > 0);
      return { date: d, xp: r?.xp ?? 0, active };
    }),
    queue: queue.slice(0, 4),
    plans: plans.map((p) => ({
      id: p.id,
      goal: p.goal,
      topics: p.topics.length,
      mastered: p.topics.filter((t) => t.status === "mastered").length,
    })),
    milestones: MILESTONES.map((m) => ({ ...m, earned: earned.has(m.id) })),
    counts: { chats: chatCount, quizzes: quizCount, decks: deckCount, dueCards },
    today: {
      chatMessages: usage?.chatMessages ?? 0,
      quizzes: usage?.quizzes ?? 0,
      decks: usage?.decks ?? 0,
      solves: usage?.solves ?? 0,
    },
    limits: LIMITS.user,
    learning: {
      topics: topics.length,
      mastered: masteredCount,
      avgMastery: assessed.length ? assessed.reduce((n, t) => n + t.mastery, 0) / assessed.length : null,
      gaps,
      reviewsDue,
    },
    recentAttempts: attempts.map((a) => ({
      topic: a.quiz.topic,
      score: a.score,
      total: a.total,
      at: a.createdAt,
    })),
  });
}
