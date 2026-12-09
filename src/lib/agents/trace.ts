/**
 * Agent trace: records each agent step of one request (input, output, timing)
 * so a full workflow run can be inspected on /plan/[id]/trace and used as
 * evidence of how the agents collaborate. Writing a trace never breaks the
 * request it describes.
 */
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type AgentName =
  | "Orchestrator"
  | "Learner Profiling"
  | "Study Material Retrieval"
  | "Learning Planner"
  | "Teaching"
  | "Assessment"
  | "Progress and Revision"
  | "Quality and Safety";

export type Workflow =
  | "create_plan"
  | "upload_material"
  | "lesson"
  | "reteach"
  | "followup"
  | "quiz"
  | "grade"
  // Runs outside a plan, stored against the user:
  | "tutor"
  | "solve"
  | "practice"
  | "flashcards"
  | "upload_file";

type Step = { agent: AgentName; action: string; input: unknown; output: unknown; durationMs: number };

const MAX_STRING = 1500;
const MAX_ARRAY = 15;

/** Keep traces readable and small: shorten long strings and arrays. */
export function compact(value: unknown, depth = 0): unknown {
  if (value == null) return null;
  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}… (${value.length} chars)` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (depth > 6) return "…";
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY).map((v) => compact(v, depth + 1));
    if (value.length > MAX_ARRAY) items.push(`… ${value.length - MAX_ARRAY} more`);
    return items;
  }
  if (typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, compact(v, depth + 1)]));
  }
  return String(value);
}

export class Tracer {
  readonly runId = randomUUID();
  private steps: Step[] = [];

  private userId: string | null = null;

  constructor(
    readonly workflow: Workflow,
    private planId: string | null,
    private topicId: string | null = null
  ) {}

  /** A run outside any plan: store it against the user instead. */
  static forUser(workflow: Workflow, userId: string) {
    const t = new Tracer(workflow, null);
    t.userId = userId;
    return t;
  }

  setPlan(planId: string) {
    this.planId = planId;
  }

  /** Record a step whose work already happened. */
  record(agent: AgentName, action: string, input: unknown, output: unknown, durationMs = 0) {
    this.steps.push({ agent, action, input: compact(input), output: compact(output), durationMs: Math.round(durationMs) });
  }

  /** Run a step and record it with its duration. Errors are recorded and rethrown. */
  async run<T>(agent: AgentName, action: string, input: unknown, fn: () => Promise<T> | T, summarize?: (out: T) => unknown): Promise<T> {
    const start = performance.now();
    try {
      const out = await fn();
      this.record(agent, action, input, summarize ? summarize(out) : out, performance.now() - start);
      return out;
    } catch (e) {
      this.record(agent, action, input, { error: e instanceof Error ? e.message : String(e) }, performance.now() - start);
      throw e;
    }
  }

  async flush() {
    if ((!this.planId && !this.userId) || this.steps.length === 0) return;
    const steps = this.steps;
    this.steps = [];
    await prisma.agentTrace
      .createMany({
        data: steps.map((s, seq) => ({
          planId: this.planId,
          // Only set for runs outside a plan, so plan traces keep writing on a
          // database that hasn't been given the userId column yet.
          ...(this.planId ? {} : { userId: this.userId }),
          topicId: this.topicId,
          runId: this.runId,
          workflow: this.workflow,
          seq,
          agent: s.agent,
          action: s.action,
          input: (s.input ?? {}) as Prisma.InputJsonValue,
          output: (s.output ?? {}) as Prisma.InputJsonValue,
          durationMs: s.durationMs,
        })),
      })
      .catch((e) => console.error("agent trace write failed", e));
  }
}
