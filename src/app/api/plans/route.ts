import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { buildPlan, syllabusSources } from "@/lib/agents/planner";
import { indexMaterial } from "@/lib/agents/retrieval";
import { MAX_DOC_CHARS, MAX_PLAN_DOCS } from "@/lib/agents/extract";
import { AgentRefusal } from "@/lib/agents/llm";
import { chooseNextStep } from "@/lib/agents/progress";
import { buildProfile } from "@/lib/agents/profiling";
import { Tracer } from "@/lib/agents/trace";
import { bumpActivity, consumeUserUsage } from "@/lib/limits";
import { limitResponse, requireUserId, toTopicState, unauthorized } from "@/lib/plans";
import { formatModelSpec, missingKeyResponse, modelFor } from "@/lib/ai/models";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  goal: z.string().trim().min(3).max(300),
  level: z.enum(["beginner", "some experience", "intermediate", "advanced"]).default("beginner"),
  hoursPerWeek: z.number().int().min(1).max(60).default(3),
  targetDate: z.string().date().optional().nullable(),
  style: z.enum(["examples", "analogies", "step-by-step", "concise summaries"]).default("examples"),
  syllabus: z.string().max(20_000).optional(),
  // Text the form already pulled out of uploaded files via /api/materials/extract.
  documents: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        kind: z.enum(["pdf", "docx", "text"]),
        pages: z.array(z.string()).min(1).max(2000),
      })
    )
    .max(MAX_PLAN_DOCS)
    .default([])
    .refine((docs) => docs.every((d) => d.pages.reduce((n, p) => n + p.length, 0) <= MAX_DOC_CHARS + 1000), "document too long"),
});

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const plans = await prisma.learningPlan.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: { topics: true },
  });
  return Response.json({
    plans: plans.map((p) => ({
      id: p.id,
      goal: p.goal,
      targetDate: p.targetDate,
      topicCount: p.topics.length,
      mastered: p.topics.filter((t) => t.status === "mastered").length,
      nextStep: chooseNextStep(p.topics.map(toTopicState)),
      updatedAt: p.updatedAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  const missing = missingKeyResponse("planner");
  if (missing) return missing;
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please check the form and try again." }, { status: 400 });
  const input = parsed.data;
  const targetDate = input.targetDate ? new Date(input.targetDate) : null;
  if (targetDate && targetDate.getTime() < Date.now()) {
    return Response.json({ error: "The target date should be in the future." }, { status: 400 });
  }
  if (!(await consumeUserUsage(userId, "plans"))) return limitResponse("plan");

  const docs = input.documents;
  const docSummary = docs.map((d) => ({ title: d.title, kind: d.kind, pages: d.pages.length, chars: d.pages.reduce((n, p) => n + p.length, 0) }));

  const tracer = new Tracer("create_plan", null);
  tracer.record(
    "Orchestrator",
    "Receive goal and choose workflow",
    { request: "POST /api/plans", ...input, syllabus: input.syllabus ? `${input.syllabus.length} chars` : null, documents: docSummary },
    {
      workflow: "create_plan",
      route: [
        ...(docs.length || input.syllabus ? ["Study Material Retrieval"] : []),
        "Learner Profiling",
        "Learning Planner",
        ...(docs.length || input.syllabus ? ["Study Material Retrieval"] : []),
        "Orchestrator",
      ],
    }
  );

  try {
    const sources = await tracer.run(
      "Study Material Retrieval",
      "Prepare syllabus sources for the planner",
      { pasted: input.syllabus ? `${input.syllabus.length} chars` : null, documents: docSummary },
      () => syllabusSources(input.syllabus, docs),
      (out) => out.map((s) => ({ source: s.name, chars: s.chars, sentToPlanner: s.sentChars, opening: s.text.slice(0, 300) }))
    );
    const profile = await tracer.run("Learner Profiling", "Build profile from stated goal, level, time, deadline and syllabus", { ...input, targetDate, syllabus: input.syllabus ? `${input.syllabus.length} chars` : null, documents: docSummary }, () =>
      buildProfile({ ...input, targetDate, syllabusDocuments: docs })
    );
    const plan = await tracer.run(
      "Learning Planner",
      sources.length ? "Build ordered topics from the learner's syllabus" : "Break goal into ordered topics and milestones",
      { model: formatModelSpec(modelFor("planner")), profile, syllabusSources: sources.map((s) => ({ name: s.name, sentChars: s.sentChars, of: s.chars })) },
      () => buildPlan(profile, sources)
    );
    const saved = await prisma.learningPlan.create({
      data: {
        userId,
        goal: input.goal,
        level: input.level,
        hoursPerWeek: input.hoursPerWeek,
        targetDate,
        style: input.style,
        summary: plan.summary,
        topics: {
          create: plan.topics.map((t, order) => ({
            order,
            title: t.title.slice(0, 200),
            summary: t.summary,
            objectives: t.objectives,
            estMinutes: t.estMinutes,
            milestone: t.milestone?.trim() || null,
          })),
        },
      },
      include: { topics: { orderBy: { order: "asc" } } },
    });
    tracer.setPlan(saved.id);

    // Keep the syllabus as plan materials, so retrieval, teaching and assessment
    // ground lessons and quizzes in it. A failure here never loses the plan.
    if (docs.length || (input.syllabus?.trim().length ?? 0) >= 200) {
      await tracer
        .run(
          "Study Material Retrieval",
          "Index syllabus as plan materials for full-text search",
          { documents: docSummary, pasted: input.syllabus ? `${input.syllabus.length} chars` : null, chunkChars: 1200, overlapChars: 200 },
          () => indexSyllabus(userId, saved.id, input.syllabus, docs)
        )
        .catch((e) => console.error("syllabus indexing failed", e));
    }
    tracer.record(
      "Orchestrator",
      "Save plan and choose first step",
      { topics: saved.topics.map((t) => ({ order: t.order, title: t.title, status: t.status })) },
      chooseNextStep(saved.topics.map(toTopicState))
    );
    await tracer.flush();
    await bumpActivity(userId, 10).catch(() => {});
    return Response.json({ id: saved.id });
  } catch (e) {
    if (e instanceof AgentRefusal) {
      return Response.json({ error: "I can't build a plan for that goal. Try another one." }, { status: 400 });
    }
    console.error("plan generation failed", e);
    return Response.json({ error: "Plan generation failed. Please try again." }, { status: 502 });
  }
}

async function indexSyllabus(
  userId: string,
  planId: string,
  pasted: string | undefined,
  docs: { title: string; kind: "pdf" | "docx" | "text"; pages: string[] }[]
) {
  const indexed: { materialId: string; title: string; indexedChars: number }[] = [];
  const skipped: { title: string; reason: string }[] = [];
  const add = async (title: string, kind: "pdf" | "docx" | "text", pages: string[]) => {
    try {
      const m = await indexMaterial({ userId, planId, title, kind, pages });
      indexed.push({ materialId: m.id, title: m.title, indexedChars: m.chars });
    } catch (e) {
      skipped.push({ title, reason: e instanceof Error ? e.message : String(e) });
    }
  };
  for (const d of docs) {
    if (!(await consumeUserUsage(userId, "uploads"))) {
      skipped.push({ title: d.title, reason: "daily upload limit reached" });
      continue;
    }
    await add(d.title, d.kind, d.pages);
  }
  if (pasted && pasted.trim().length >= 200) await add("Syllabus (pasted)", "text", [pasted.trim()]);
  return { indexed, skipped };
}
