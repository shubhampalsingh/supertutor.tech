import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId, unauthorized } from "@/lib/plans";
import { reviewQuestions } from "@/lib/quizResults";

export const dynamic = "force-dynamic";

/**
 * Every submitted quiz with the learner's answers, newest first: plan topic
 * quizzes and Practice quizzes. Optional ?topicId= narrows to one plan topic.
 */
export async function GET(req: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const topicId = req.nextUrl.searchParams.get("topicId") || undefined;

  const attempts = await prisma.quizAttempt.findMany({
    where: { quiz: { userId, ...(topicId ? { topicId } : {}) } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { quiz: { select: { id: true, topic: true, topicId: true, difficulty: true, questions: true } } },
  });

  // Quizzes keep the topic id only; look up which plan each topic belongs to.
  const topicIds = [...new Set(attempts.map((a) => a.quiz.topicId).filter((x): x is string => !!x))];
  const topics = topicIds.length
    ? await prisma.planTopic.findMany({
        where: { id: { in: topicIds }, plan: { userId } },
        select: { id: true, title: true, planId: true, plan: { select: { goal: true } } },
      })
    : [];
  const byId = new Map(topics.map((t) => [t.id, t]));

  return Response.json({
    attempts: attempts.map((a) => {
      const t = a.quiz.topicId ? byId.get(a.quiz.topicId) : undefined;
      return {
        id: a.id,
        createdAt: a.createdAt.toISOString(),
        score: a.score,
        total: a.total,
        topic: a.quiz.topic,
        difficulty: a.quiz.difficulty,
        plan: t ? { id: t.planId, goal: t.plan.goal, topicId: t.id } : null,
        questions: reviewQuestions(a.quiz.questions, a.answers),
      };
    }),
  });
}
