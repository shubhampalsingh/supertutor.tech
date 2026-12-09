import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOwnedPlan, notFound, requireUserId, unauthorized } from "@/lib/plans";
import { groupRuns } from "@/lib/traceRuns";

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
  return Response.json({
    plan: { id: plan.id, goal: plan.goal },
    runs: groupRuns(rows, (tid) => titles.get(tid) ?? null),
  });
}
