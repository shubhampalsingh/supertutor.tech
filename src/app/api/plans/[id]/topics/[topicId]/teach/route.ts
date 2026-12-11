import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { streamText } from "@/lib/agents/llm";
import { retrievePassages } from "@/lib/agents/retrieval";
import { teachingSystem } from "@/lib/agents/teaching";
import { checkGrounding } from "@/lib/agents/quality";
import { Tracer } from "@/lib/agents/trace";
import { bumpActivity, consumeUserUsage } from "@/lib/limits";
import { getOwnedPlan, limitResponse, notFound, requireUserId, strings, unauthorized } from "@/lib/plans";
import { formatModelSpec, missingKeyResponse, modelFor } from "@/lib/ai/models";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const sourceSchema = z.object({ ref: z.string(), title: z.string(), page: z.number().nullable(), snippet: z.string() });

const bodySchema = z.object({
  mode: z.enum(["lesson", "reteach", "followup"]).default("lesson"),
  /** Saved lesson the follow-up belongs to, so the answer is kept with it. */
  lessonId: z.string().max(64).optional(),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20_000), sources: z.array(sourceSchema).max(20).optional() }))
    .max(40)
    .default([]),
});

type Ctx = { params: Promise<{ id: string; topicId: string }> };

/**
 * Saved lesson for this topic, so revisiting shows it instead of writing a new one.
 * A re-explanation targets the latest quiz mistakes, so a saved one is only
 * returned while no quiz on this topic has been submitted since it was written.
 */
export async function GET(req: NextRequest, { params }: Ctx) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id, topicId } = await params;
  const mode = req.nextUrl.searchParams.get("mode") === "reteach" ? "reteach" : "lesson";
  const plan = await getOwnedPlan(userId, id);
  if (!plan?.topics.some((t) => t.id === topicId)) return notFound("Topic");

  const lesson = await prisma.topicLesson.findFirst({ where: { topicId, mode }, orderBy: { createdAt: "desc" } });
  if (lesson && mode === "reteach") {
    const newerAttempt = await prisma.quizAttempt.findFirst({
      where: { createdAt: { gt: lesson.createdAt }, quiz: { userId, topicId } },
      select: { id: true },
    });
    if (newerAttempt) return Response.json({ lesson: null });
  }
  return Response.json({
    lesson: lesson && {
      id: lesson.id,
      mode: lesson.mode,
      content: lesson.content,
      sources: lesson.sources,
      messages: lesson.messages,
      createdAt: lesson.createdAt.toISOString(),
    },
  });
}

/** Teaching agent: streams a lesson / re-explanation / follow-up answer with sources. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const missing = missingKeyResponse("teaching");
  if (missing) return missing;
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id, topicId } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { mode, messages, lessonId } = parsed.data;
  if (mode === "followup" && messages.at(-1)?.role !== "user") {
    return Response.json({ error: "Ask a question first." }, { status: 400 });
  }

  const plan = await getOwnedPlan(userId, id);
  const topic = plan?.topics.find((t) => t.id === topicId);
  if (!plan || !topic) return notFound("Topic");
  if (!(await consumeUserUsage(userId, "chatMessages"))) return limitResponse("tutor message");

  const tracer = new Tracer(mode, id, topicId);
  const weakConcepts = strings(topic.weakConcepts);
  tracer.record(
    "Orchestrator",
    "Route request to teaching workflow",
    { request: `POST teach (mode: ${mode})`, topic: topic.title, status: topic.status, mastery: topic.mastery, weakConcepts },
    { workflow: mode, route: ["Study Material Retrieval", "Teaching", "Quality and Safety"] }
  );
  const lastQuestion = mode === "followup" ? messages.at(-1)!.content : "";
  const query = [topic.title, ...strings(topic.objectives), ...weakConcepts, lastQuestion].join(" ");
  const passages = await tracer.run(
    "Study Material Retrieval",
    "Retrieve relevant passages (Postgres full-text search)",
    { query },
    () => retrievePassages({ userId, planId: id, query }),
    (ps) => ps.map((p) => ({ ref: p.ref, title: p.title, page: p.page, snippet: p.content.slice(0, 240) }))
  );

  const system = teachingSystem({
    goal: plan.goal,
    level: plan.level,
    style: plan.style,
    topic: { title: topic.title, summary: topic.summary, objectives: strings(topic.objectives), weakConcepts },
    passages,
    mode,
  });

  const apiMessages =
    mode === "followup"
      ? messages
      : [{ role: "user" as const, content: mode === "reteach" ? "I'm still confused. Please explain this topic another way." : `Teach me: ${topic.title}` }];

  if (topic.status === "todo") {
    await prisma.planTopic.update({ where: { id: topic.id }, data: { status: "learning", lastStudiedAt: new Date() } });
  } else {
    await prisma.planTopic.update({ where: { id: topic.id }, data: { lastStudiedAt: new Date() } });
  }
  await prisma.learningPlan.update({ where: { id }, data: { updatedAt: new Date() } });

  const sources = passages.map((p) => ({
    ref: p.ref,
    title: p.title,
    page: p.page,
    snippet: p.content.slice(0, 280),
  }));

  // Lessons and re-explanations are saved under an id chosen now, so the
  // browser can attach later follow-ups to the same saved lesson.
  const savedId = mode === "followup" ? lessonId ?? null : randomUUID();
  const startedAt = performance.now();
  return streamText({
    role: "teaching",
    system,
    messages: apiMessages,
    effort: mode === "followup" ? "low" : "medium",
    headers: {
      "x-sources": Buffer.from(JSON.stringify(sources)).toString("base64url"),
      ...(savedId ? { "x-lesson-id": savedId } : {}),
    },
    onDone: async (full) => {
      await saveLesson({ savedId, topicId, mode, full, sources, messages }).catch((e) => console.error("saving lesson failed", e));
      tracer.record(
        "Teaching",
        mode === "reteach" ? "Re-explain the topic a different way" : mode === "followup" ? "Answer follow-up question" : "Deliver lesson",
        { model: formatModelSpec(modelFor("teaching")), mode, level: plan.level, style: plan.style, objectives: strings(topic.objectives), passages: passages.map((p) => p.ref), question: lastQuestion || null, systemPromptChars: system.length },
        { lesson: full, chars: full.length },
        performance.now() - startedAt
      );
      tracer.record("Quality and Safety", "Check citations against retrieved passages", { passages: passages.map((p) => p.ref) }, checkGrounding(full, passages));
      await tracer.flush();
      await bumpActivity(userId, 5).catch(() => null);
    },
  });
}

type Source = z.infer<typeof sourceSchema>;

async function saveLesson(opts: {
  savedId: string | null;
  topicId: string;
  mode: "lesson" | "reteach" | "followup";
  full: string;
  sources: Source[];
  messages: { role: "user" | "assistant"; content: string; sources?: Source[] }[];
}) {
  const { savedId, topicId, mode, full, sources, messages } = opts;
  if (!savedId) return;
  if (mode !== "followup") {
    await prisma.topicLesson.create({ data: { id: savedId, topicId, mode, content: full, sources } });
    return;
  }
  // The browser sends the lesson followed by the conversation under it; keep
  // everything after the lesson, plus this answer.
  const lesson = await prisma.topicLesson.findFirst({ where: { id: savedId, topicId }, select: { id: true } });
  if (!lesson) return;
  const thread = [...messages.slice(1), { role: "assistant" as const, content: full, sources }];
  await prisma.topicLesson.update({ where: { id: lesson.id }, data: { messages: thread } });
}
