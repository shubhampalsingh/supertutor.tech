import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateTopicQuiz } from "@/lib/agents/assessment";
import { AgentRefusal } from "@/lib/agents/llm";
import { retrievePassages } from "@/lib/agents/retrieval";
import { Tracer } from "@/lib/agents/trace";
import { consumeUserUsage } from "@/lib/limits";
import { getOwnedPlan, limitResponse, notFound, requireUserId, strings, unauthorized } from "@/lib/plans";
import { formatModelSpec, missingKeyResponse, modelFor } from "@/lib/ai/models";
import { chooseNextStep } from "@/lib/agents/progress";
import { toTopicState } from "@/lib/plans";
import { reviewQuestions, type StoredTopicQuiz } from "@/lib/quizResults";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  count: z.number().int().min(3).max(10).default(5),
});

type Ctx = { params: Promise<{ id: string; topicId: string }> };

/**
 * The topic's latest saved quiz, so revisiting the Quiz tab picks up where the
 * learner left off instead of writing new questions. Unanswered: questions only
 * (the answer key stays on the server). Submitted: the marked attempt.
 */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id, topicId } = await params;
  const plan = await getOwnedPlan(userId, id);
  const topic = plan?.topics.find((t) => t.id === topicId);
  if (!plan || !topic) return notFound("Topic");

  const quiz = await prisma.quiz.findFirst({
    where: { userId, topicId },
    orderBy: { createdAt: "desc" },
    include: { attempts: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!quiz) return Response.json({ quiz: null });
  const stored = quiz.questions as unknown as StoredTopicQuiz;
  const items = stored.items ?? [];
  const base = {
    quizId: quiz.id,
    difficulty: quiz.difficulty,
    createdAt: quiz.createdAt.toISOString(),
    questions: items.map((q) => ({ question: q.question, options: q.options })),
  };
  const attempt = quiz.attempts[0];
  if (!attempt) return Response.json({ quiz: base, grade: null });

  // Already submitted: show the marked attempt with the topic's current progress.
  const results = reviewQuestions(stored, attempt.answers).map((r) => ({
    correct: r.correct,
    picked: r.picked,
    answerIndex: r.answerIndex,
    explanation: r.explanation,
    concept: r.concept,
    source: r.source,
  }));
  return Response.json({
    quiz: base,
    grade: {
      score: attempt.score,
      total: attempt.total,
      submittedAt: attempt.createdAt.toISOString(),
      results,
      outcome: {
        mastery: topic.mastery,
        status: topic.status,
        nextReviewAt: (topic.nextReviewAt ?? new Date()).toISOString(),
        weakConcepts: strings(topic.weakConcepts),
        decision: topic.status === "mastered" ? "advance" : "reteach",
      },
      nextStep: chooseNextStep(plan.topics.map(toTopicState)),
      reward: null,
    },
  });
}

/** Assessment agent: builds a topic quiz. Answers stay on the server until grading. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const missing = missingKeyResponse("assessment");
  if (missing) return missing;
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id, topicId } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  const plan = await getOwnedPlan(userId, id);
  const topic = plan?.topics.find((t) => t.id === topicId);
  if (!plan || !topic) return notFound("Topic");
  if (!(await consumeUserUsage(userId, "quizzes"))) return limitResponse("quiz");

  const tracer = new Tracer("quiz", id, topicId);
  const weakConcepts = strings(topic.weakConcepts);
  // Harder questions once the learner is doing well on this topic.
  const difficulty = topic.mastery >= 0.75 ? "hard" : topic.mastery >= 0.4 ? "medium" : "easy";
  tracer.record(
    "Orchestrator",
    "Route request to assessment workflow",
    { request: "POST quiz", topic: topic.title, mastery: topic.mastery, count: parsed.data.count },
    { workflow: "quiz", difficulty, rule: "mastery >= 0.75 hard, >= 0.4 medium, else easy", route: ["Study Material Retrieval", "Assessment", "Quality and Safety"] }
  );
  const query = [topic.title, ...strings(topic.objectives), ...weakConcepts].join(" ");
  const passages = await tracer.run(
    "Study Material Retrieval",
    "Retrieve passages to ground the questions",
    { query },
    () => retrievePassages({ userId, planId: id, query }),
    (ps) => ps.map((p) => ({ ref: p.ref, title: p.title, page: p.page, snippet: p.content.slice(0, 240) }))
  );

  try {
    const { questions, checks } = await tracer.run("Assessment", "Write topic quiz (structured JSON output)", { model: formatModelSpec(modelFor("assessment")), topic: topic.title, objectives: strings(topic.objectives), weakConcepts, difficulty, count: parsed.data.count, passages: passages.map((p) => p.ref) }, () => generateTopicQuiz({
      goal: plan.goal,
      level: plan.level,
      topic: { title: topic.title, objectives: strings(topic.objectives), weakConcepts },
      passages,
      count: parsed.data.count,
      difficulty,
    }), (r) => ({ questions: r.questions }));
    tracer.record("Quality and Safety", "Validate quiz structure and citations", { generated: checks.generated }, checks);
    if (questions.length === 0) throw new Error("no questions");
    const sources = Object.fromEntries(
      passages.map((p) => [p.ref, { title: p.title, page: p.page, snippet: p.content.slice(0, 400) }])
    );
    const quiz = await prisma.quiz.create({
      data: {
        userId,
        topicId,
        topic: topic.title,
        difficulty,
        questions: { items: questions, sources },
      },
    });
    tracer.record("Orchestrator", "Store answer key on server, send questions only", { quizId: quiz.id }, { sentToLearner: questions.map((q) => ({ question: q.question, options: q.options })) });
    await tracer.flush();
    return Response.json({
      quizId: quiz.id,
      difficulty,
      createdAt: quiz.createdAt.toISOString(),
      questions: questions.map((q) => ({ question: q.question, options: q.options })),
    });
  } catch (e) {
    await tracer.flush();
    if (e instanceof AgentRefusal) return Response.json({ error: "I couldn't write a quiz for this topic." }, { status: 400 });
    console.error("topic quiz failed", e);
    return Response.json({ error: "Quiz generation failed. Please try again." }, { status: 502 });
  }
}
