import type { AgentTrace } from "@prisma/client";

/** Group trace rows into workflow runs, newest first, each with ordered steps. */
export function groupRuns(rows: AgentTrace[], topicTitle: (id: string) => string | null = () => null) {
  const runs = new Map<string, { runId: string; workflow: string; topic: string | null; startedAt: Date; steps: AgentTrace[] }>();
  for (const r of rows) {
    let run = runs.get(r.runId);
    if (!run) {
      run = { runId: r.runId, workflow: r.workflow, topic: r.topicId ? topicTitle(r.topicId) : null, startedAt: r.createdAt, steps: [] };
      runs.set(r.runId, run);
    }
    run.steps.push(r);
    if (r.createdAt < run.startedAt) run.startedAt = r.createdAt;
  }
  return [...runs.values()]
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
    .map((run) => ({
      ...run,
      steps: run.steps
        .sort((a, b) => a.seq - b.seq)
        .map((s) => ({ seq: s.seq, agent: s.agent, action: s.action, input: s.input, output: s.output, durationMs: s.durationMs, at: s.createdAt })),
    }));
}
