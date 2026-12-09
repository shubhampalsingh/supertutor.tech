import { prisma } from "@/lib/prisma";
import { requireUserId, unauthorized } from "@/lib/plans";
import { groupRuns } from "@/lib/traceRuns";

export const dynamic = "force-dynamic";

/** Agent trace for runs outside a plan: Tutor, Solve, Practice, Flashcards and file uploads. */
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const rows = await prisma.agentTrace.findMany({
    where: { userId, planId: null },
    orderBy: [{ createdAt: "desc" }, { seq: "asc" }],
    take: 400,
  });
  return Response.json({ runs: groupRuns(rows) });
}
