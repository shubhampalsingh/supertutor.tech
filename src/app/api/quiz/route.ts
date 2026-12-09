import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AgentRefusal, jsonCall } from "@/lib/agents/llm";
import { bumpActivity, consumeGuestUsage, consumeUserUsage } from "@/lib/limits";
import { missingKeyResponse } from "@/lib/ai/models";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({
  topic: z.string().min(2).max(200),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  count: z.number().int().min(3).max(10).default(5),
  gradeLevel: z.string().max(60).optional(),
});

const quizJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          answerIndex: { type: "integer" },
          explanation: { type: "string" },
        },
        required: ["question", "options", "answerIndex", "explanation"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "questions"],
  additionalProperties: false,
} as const;

export async function POST(req: NextRequest) {
  const missing = missingKeyResponse("quiz");
  if (missing) return missing;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const { topic, difficulty, count, gradeLevel } = parsed.data;

  const session = await auth();
  const userId = session?.user?.id ?? null;
  const allowed = userId
    ? await consumeUserUsage(userId, "quizzes")
    : await consumeGuestUsage("quizzes");
  if (!allowed) {
    return Response.json(
      {
        error: userId
          ? "You've reached today's quiz limit. It resets at midnight UTC."
          : "You have used the guest limit. Sign in with Google to continue.",
        limitReached: true,
      },
      { status: 429 }
    );
  }

  let quiz: { title: string; questions: unknown[] };
  try {
    quiz = await jsonCall<typeof quiz>({
      role: "quiz",
      fallback: false,
      maxTokens: 8000,
      effort: "medium",
      schema: quizJsonSchema,
      system:
        "You generate fun, accurate multiple-choice practice quizzes for students. " +
        "Each question has exactly 4 options and exactly one correct answer at answerIndex (0-3). " +
        "Vary the position of the correct answer. Explanations are 1-2 friendly sentences that teach, not just state. " +
        "Match the difficulty and (if given) grade level. Keep math in plain text.",
      user: `Create a ${difficulty} quiz with ${count} questions on: ${topic}${
        gradeLevel ? ` (student level: ${gradeLevel})` : ""
      }`,
    });
  } catch (e) {
    if (e instanceof AgentRefusal) {
      return Response.json({ error: "That topic isn't something I can quiz on. Please try a different topic." }, { status: 400 });
    }
    console.error("quiz generation failed", e);
    return Response.json({ error: "Quiz generation failed. Please try again." }, { status: 502 });
  }

  let quizId: string | null = null;
  if (userId) {
    const saved = await prisma.quiz.create({
      data: { userId, topic, difficulty, questions: quiz.questions as object[] },
    });
    quizId = saved.id;
    await bumpActivity(userId, 10).catch(() => {});
  }

  return Response.json({ quizId, ...quiz });
}
