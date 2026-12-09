/**
 * Grounded answering evaluation (needs the API key of the model under test).
 * For a sample of SciQ test questions, the app's retrieval agent fetches
 * passages, then the model answers the multiple-choice question under the same
 * grounding rules the Teaching agent uses and cites the passage it relied on.
 * Measures answer accuracy against the SciQ key, citation validity (cited
 * passage was actually retrieved), citation correctness (cited passage is the
 * gold support) and latency.
 */
import { jsonCall } from "@/lib/agents/llm";
import { formatPassages, retrievePassages } from "@/lib/agents/retrieval";
import { QUALITY_RULES } from "@/lib/agents/teaching";
import { formatModelSpec, type ModelSpec } from "@/lib/ai/models";
import { rng, shuffle, type SciQItem } from "./dataset";
import { EVAL_PLAN, EVAL_USER, type Corpus } from "./retrieval";

const schema = {
  type: "object",
  properties: {
    answerIndex: { type: "integer" },
    sourceRef: { type: "string" },
    explanation: { type: "string" },
  },
  required: ["answerIndex", "sourceRef", "explanation"],
  additionalProperties: false,
} as const;

export type LlmResult = {
  model: string;
  questions: number;
  accuracy: number;
  citationRate: number;
  validCitationRate: number;
  goldCitationRate: number;
  errors: number;
  latencyMs: { median: number; p95: number };
  examples: unknown[];
};

export async function evaluateGroundedAnswers(items: SciQItem[], corpus: Corpus, n: number, model: ModelSpec): Promise<LlmResult> {
  const rand = rng(42);
  const qs = shuffle(items.filter((q) => q.support.trim()), rand).slice(0, n);
  let correct = 0, cited = 0, valid = 0, gold = 0, errors = 0;
  const lat: number[] = [];
  const examples: unknown[] = [];
  for (const [i, q] of qs.entries()) {
    const options = shuffle([q.correct_answer, q.distractor1, q.distractor2, q.distractor3], rand);
    const answer = options.indexOf(q.correct_answer);
    const passages = await retrievePassages({ userId: EVAL_USER, planId: EVAL_PLAN, query: q.question });
    const t0 = performance.now();
    try {
      const out = await jsonCall<{ answerIndex: number; sourceRef: string; explanation: string }>({
        role: "teaching",
        model,
        effort: "low",
        maxTokens: 2000,
        system:
          "You are the Teaching agent in SuperTutor answering a learner's multiple-choice question (evaluation run). " +
          "Pick the correct option (answerIndex 0-3), set sourceRef to the passage id you relied on or \"\" if none supports it, and explain in one sentence.\n\n" +
          QUALITY_RULES,
        user: `Question: ${q.question}\nOptions:\n${options.map((o, j) => `${j}. ${o}`).join("\n")}\n\nPassages from the learner's materials:\n${formatPassages(passages)}`,
        schema,
      });
      lat.push(performance.now() - t0);
      const ok = out.answerIndex === answer;
      if (ok) correct++;
      const ref = passages.find((p) => p.ref === out.sourceRef);
      if (out.sourceRef) cited++;
      if (ref) valid++;
      if (ref && corpus.goldOf.get(q.support.trim()) === `${ref.materialId}:${ref.page}`) gold++;
      if (examples.length < 3) examples.push({ question: q.question, options, expected: answer, got: out, retrieved: passages.map((p) => p.ref) });
    } catch (e) {
      errors++;
      console.error(`\n  question ${i + 1} failed: ${e instanceof Error ? e.message : e}`);
    }
    process.stdout.write(`\r  grounded answers: ${i + 1}/${qs.length}`);
  }
  process.stdout.write("\n");
  lat.sort((a, b) => a - b);
  const done = qs.length - errors;
  return {
    model: formatModelSpec(model),
    questions: qs.length,
    accuracy: done ? correct / done : 0,
    citationRate: done ? cited / done : 0,
    validCitationRate: cited ? valid / cited : 0,
    goldCitationRate: done ? gold / done : 0,
    errors,
    latencyMs: { median: Math.round(lat[Math.floor(lat.length / 2)] ?? 0), p95: Math.round(lat[Math.floor(lat.length * 0.95)] ?? 0) },
    examples,
  };
}
