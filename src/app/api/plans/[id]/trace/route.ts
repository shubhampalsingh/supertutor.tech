import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOwnedPlan, notFound, requireUserId, unauthorized } from "@/lib/plans";

export const dynamic = "force-dynamic";

/** Agent trace for a plan: recent workflow runs, each with its ordered agent steps. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const plan = await getOwnedPlan(userId, id);
  if (!plan) return notFound();

  const rows = await prisma.agentTrace.findMany({
    where: { planId: id },
    orderBy: [{ createdAt: "desc" }, { seq: "asc" }],
    take: 400,
  });
  const titles = new Map(plan.topics.map((t) => [t.id, t.title]));
  const runs = new Map<string, { runId: string; workflow: string; topic: string | null; startedAt: Date; steps: typeof rows }>();
  for (const r of rows) {
    let run = runs.get(r.runId);
    if (!run) {
      run = { runId: r.runId, workflow: r.workflow, topic: r.topicId ? titles.get(r.topicId) ?? null : null, startedAt: r.createdAt, steps: [] };
      runs.set(r.runId, run);
    }
    run.steps.push(r);
    if (r.createdAt < run.startedAt) run.startedAt = r.createdAt;
  }
  return Response.json({
    plan: { id: plan.id, goal: plan.goal },
    runs: [...runs.values()]
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .map((run) => ({
        ...run,
        steps: run.steps
          .sort((a, b) => a.seq - b.seq)
          .map((s) => ({ seq: s.seq, agent: s.agent, action: s.action, input: s.input, output: s.output, durationMs: s.durationMs, at: s.createdAt })),
      })),
  });
}
