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

const bodySchema = z.object({
  mode: z.enum(["lesson", "reteach", "followup"]).default("lesson"),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20_000) }))
    .max(40)
    .default([]),
});

type Ctx = { params: Promise<{ id: string; topicId: string }> };

/** Teaching agent: streams a lesson / re-explanation / follow-up answer with sources. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const missing = missingKeyResponse("teaching");
  if (missing) return missing;
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id, topicId } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { mode, messages } = parsed.data;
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

  const startedAt = performance.now();
  return streamText({
    role: "teaching",
    system,
    messages: apiMessages,
    effort: mode === "followup" ? "low" : "medium",
    headers: { "x-sources": Buffer.from(JSON.stringify(sources)).toString("base64url") },
    onDone: async (full) => {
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
