/**
 * Study Material Retrieval agent evaluation.
 * Every unique SciQ support paragraph (all three splits, so the train split acts
 * as a large pool of distractor passages) is indexed with the app's own
 * indexMaterial(). Each validation/test question is then sent to the app's own
 * retrievePassages(); a hit means the question's gold support paragraph is
 * among the returned passages.
 */
import { prisma } from "@/lib/prisma";
import { indexMaterial, retrievePassages, type Passage } from "@/lib/agents/retrieval";
import type { SciQItem, Split } from "./dataset";

export const EVAL_USER = "eval-user";
export const EVAL_PLAN = "eval-plan";
const BATCH = 500;

export type Corpus = { goldOf: Map<string, string> }; // support text → "materialId:page"

export async function buildCorpus(data: Record<Split, SciQItem[]>): Promise<Corpus> {
  await prisma.user.upsert({ where: { id: EVAL_USER }, update: {}, create: { id: EVAL_USER, name: "Evaluation" } });
  await prisma.learningPlan.upsert({
    where: { id: EVAL_PLAN },
    update: {},
    create: { id: EVAL_PLAN, userId: EVAL_USER, goal: "SciQ evaluation corpus" },
  });
  await prisma.material.deleteMany({ where: { userId: EVAL_USER } });

  const supports = [...new Set([...data.train, ...data.valid, ...data.test].map((q) => q.support.trim()).filter(Boolean))];
  const goldOf = new Map<string, string>();
  for (let i = 0; i < supports.length; i += BATCH) {
    const pages = supports.slice(i, i + BATCH);
    const m = await indexMaterial({ userId: EVAL_USER, planId: EVAL_PLAN, title: `SciQ supports ${i / BATCH + 1}`, kind: "text", pages });
    pages.forEach((p, j) => goldOf.set(p, `${m.id}:${j + 1}`));
    process.stdout.write(`\r  indexed ${Math.min(i + BATCH, supports.length)}/${supports.length} passages`);
  }
  process.stdout.write("\n");
  return { goldOf };
}

export type RetrievalResult = {
  split: Split;
  queries: number;
  hitAt: Record<number, number>;
  mrrAt10: number;
  noResult: number;
  latencyMs: { median: number; p95: number };
};

export const KS = [1, 3, 5, 6, 10];

export async function evaluateRetrieval(split: Split, items: SciQItem[], corpus: Corpus): Promise<RetrievalResult> {
  const qs = items.filter((q) => q.support.trim());
  const hits: Record<number, number> = Object.fromEntries(KS.map((k) => [k, 0]));
  let rr = 0;
  let none = 0;
  const lat: number[] = [];
  for (const [i, q] of qs.entries()) {
    const gold = corpus.goldOf.get(q.support.trim());
    const t0 = performance.now();
    const passages: Passage[] = await retrievePassages({ userId: EVAL_USER, planId: EVAL_PLAN, query: q.question, limit: 10 });
    lat.push(performance.now() - t0);
    if (passages.length === 0) none++;
    const rank = passages.findIndex((p) => `${p.materialId}:${p.page}` === gold);
    if (rank >= 0) {
      rr += 1 / (rank + 1);
      for (const k of KS) if (rank < k) hits[k]++;
    }
    if (i % 50 === 0) process.stdout.write(`\r  ${split}: ${i + 1}/${qs.length} queries`);
  }
  process.stdout.write(`\r  ${split}: ${qs.length}/${qs.length} queries\n`);
  lat.sort((a, b) => a - b);
  return {
    split,
    queries: qs.length,
    hitAt: Object.fromEntries(KS.map((k) => [k, hits[k] / qs.length])),
    mrrAt10: rr / qs.length,
    noResult: none,
    latencyMs: { median: Math.round(lat[Math.floor(lat.length / 2)]), p95: Math.round(lat[Math.floor(lat.length * 0.95)]) },
  };
}
