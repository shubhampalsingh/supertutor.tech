/**
 * SuperTutor evaluation runner.
 *
 *   npm run eval                      retrieval + progress (no API key needed)
 *   npm run eval -- --llm 100         also grounded answering on 100 test questions
 *   npm run eval -- --only progress   just the simulation (no database needed)
 *
 * Model comparison for grounded answering (same questions, same seed):
 *   npm run eval -- --only llm --llm 100 --model openai:gpt-5.4
 *   npm run eval -- --only llm --llm 100 --models anthropic:claude-opus-5-5,openai:gpt-5.4,google:gemini-3.8-flash
 * Without --model/--models it uses the Teaching agent's configured model
 * (AI_MODEL_TEACHING, AI_MODEL, else ANTHROPIC_MODEL). Each model needs its
 * provider's key; models without one are skipped.
 *
 * Needs DATABASE_URL (any Postgres; the eval uses its own user and plan and
 * cleans up its own rows). Writes eval/results/<part>.md and <part>.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";
import { MASTERY_THRESHOLD } from "@/lib/agents/progress";
import { loadSciQ } from "./dataset";
import { buildCorpus, evaluateRetrieval, KS, EVAL_USER, type RetrievalResult } from "./retrieval";
import { evaluateDecisions, simulateLearners, THRESHOLDS, type Metrics } from "./progress";
import { evaluateGroundedAnswers, type LlmResult } from "./llm";
import { formatModelSpec, missingKey, modelFor, parseModelSpec, type ModelSpec } from "@/lib/ai/models";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] ?? "" : null;
};
const only = flag("only");
const llmN = Number(flag("llm") ?? (only === "llm" ? 100 : 0));
const modelArgs = [flag("model"), flag("models")]
  .filter((v): v is string => Boolean(v))
  .flatMap((v) => v.split(","))
  .map((v) => v.trim())
  .filter(Boolean);
const llmModels: ModelSpec[] = modelArgs.length ? modelArgs.map(parseModelSpec) : [modelFor("teaching")];
const slug = (m: ModelSpec) => formatModelSpec(m).replace(/[^a-zA-Z0-9.-]+/g, "_");
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

async function main() {
  const started = new Date();
  const dir = join(__dirname, "results");
  mkdirSync(dir, { recursive: true });
  let out: Record<string, unknown> = {};
  let md: string[] = [];
  const save = (part: string) => {
    writeFileSync(join(dir, `${part}.json`), JSON.stringify({ startedAt: started.toISOString(), ...out }, null, 2));
    writeFileSync(join(dir, `${part}.md`), [`Run: ${started.toISOString()}`, ``, ...md].join("\n"));
    console.log(`Wrote eval/results/${part}.md and ${part}.json`);
    out = {};
    md = [];
  };

  // ---------- Progress and Revision + Orchestrator (simulation) ----------
  if (!only || only === "progress") {
    console.log("Progress agent simulation");
    const valid = simulateLearners(1000, 1);
    const test = simulateLearners(1000, 2);
    const sweep = THRESHOLDS.map((t) => ({ threshold: t, afterQuiz2: evaluateDecisions(valid, t)[1] }));
    const best = sweep.reduce((a, b) => (b.afterQuiz2.f1 > a.afterQuiz2.f1 ? b : a));
    const testCurrent = evaluateDecisions(test, MASTERY_THRESHOLD);
    const testBest = evaluateDecisions(test, best.threshold);
    out.progress = { learners: { validation: 1000, test: 1000 }, sweep, chosenThreshold: best.threshold, appThreshold: MASTERY_THRESHOLD, testCurrent, testBest };

    const row = (label: string, m: Metrics) =>
      `| ${label} | ${pct(m.accuracy)} | ${pct(m.precision)} | ${pct(m.recall)} | ${pct(m.f1)} | ${m.tp} / ${m.fp} / ${m.tn} / ${m.fn} |`;
    md.push(
      `## Progress and Revision agent: mastery decisions (simulation)`,
      ``,
      `2,000 simulated learners with a hidden ability p between 0.2 and 1.0, split 1,000 validation (seed 1) and 1,000 test (seed 2). A learner has truly mastered the topic when p >= 0.75. Each takes four 5-question quizzes; after each quiz the app's updateMastery() rule and pass rule decide "mastered" or "revise". Positive class = mastered.`,
      ``,
      `### Validation: choosing the mastery threshold (decision after quiz 2)`,
      ``,
      `| Threshold | Accuracy | Precision | Recall | F1 | TP / FP / TN / FN |`,
      `|---|---|---|---|---|---|`,
      ...sweep.map((s) => row(String(s.threshold), s.afterQuiz2)),
      ``,
      `Best F1 on validation: threshold ${best.threshold}. The app uses ${MASTERY_THRESHOLD}.`,
      ``,
      `### Test set, app threshold ${MASTERY_THRESHOLD}, by number of quizzes taken`,
      ``,
      `| After quiz | Accuracy | Precision | Recall | F1 | TP / FP / TN / FN |`,
      `|---|---|---|---|---|---|`,
      ...testCurrent.map((m, i) => row(String(i + 1), m)),
      ``
    );
    if (best.threshold !== MASTERY_THRESHOLD) {
      md.push(
        `### Test set, validation-chosen threshold ${best.threshold}`,
        ``,
        `| After quiz | Accuracy | Precision | Recall | F1 | TP / FP / TN / FN |`,
        `|---|---|---|---|---|---|`,
        ...testBest.map((m, i) => row(String(i + 1), m)),
        ``
      );
    }
    save("progress");
  }

  // ---------- Retrieval (+ optional grounded answering) ----------
  if (!only || only === "retrieval" || only === "llm" || llmN > 0) {
    const data = await loadSciQ();
    console.log(`SciQ loaded: train ${data.train.length}, validation ${data.valid.length}, test ${data.test.length}`);
    console.log("Indexing corpus with the app's retrieval agent");
    const t0 = performance.now();
    const corpus = await buildCorpus(data);
    const indexSeconds = (performance.now() - t0) / 1000;
    const chunks = await prisma.materialChunk.count({ where: { material: { userId: EVAL_USER } } });

    if (!only || only === "retrieval") {
      const results: RetrievalResult[] = [];
      for (const split of ["valid", "test"] as const) results.push(await evaluateRetrieval(split, data[split], corpus));
      out.retrieval = { corpusPassages: corpus.goldOf.size, chunks, indexSeconds, results };
      md.push(
        `## Study Material Retrieval agent (SciQ)`,
        ``,
        `Dataset: SciQ (Welbl, Liu and Gardner, 2017), 13,679 science questions, official split 11,679 train / 1,000 validation / 1,000 test (85 / 7.5 / 7.5). Nothing is trained: the train split's support paragraphs act as distractor passages in the index, validation is used to choose settings, and test gives the final figures. Questions with no support paragraph are skipped.`,
        ``,
        `Corpus: ${corpus.goldOf.size.toLocaleString()} unique support paragraphs, cleaned and split into ${chunks.toLocaleString()} chunks (1,200 characters, 200 overlap) by the app's indexMaterial(), indexed in ${indexSeconds.toFixed(0)} s. Query = the question text, sent to the app's retrievePassages() (Postgres full-text search, English stemming and stop words). Hit@k = the question's gold paragraph is in the top k. The app sends the top 6 to the Teaching and Assessment agents.`,
        ``,
        `| Split | Queries | ${KS.map((k) => `Hit@${k}`).join(" | ")} | MRR@10 | No result | Median latency | p95 latency |`,
        `|---|---|${KS.map(() => "---").join("|")}|---|---|---|---|`,
        ...results.map(
          (r) =>
            `| ${r.split === "valid" ? "Validation" : "Test"} | ${r.queries} | ${KS.map((k) => pct(r.hitAt[k])).join(" | ")} | ${r.mrrAt10.toFixed(3)} | ${r.noResult} | ${r.latencyMs.median} ms | ${r.latencyMs.p95} ms |`
        ),
        ``
      );
      save("retrieval");
    }

    if (llmN > 0) {
      const results: LlmResult[] = [];
      for (const model of llmModels) {
        const key = missingKey(model);
        if (key) {
          console.log(`Skipping grounded answering for ${formatModelSpec(model)}: ${key} is not set.`);
          continue;
        }
        console.log(`Grounded answering on ${llmN} test questions with ${formatModelSpec(model)}`);
        const r: LlmResult = await evaluateGroundedAnswers(data.test, corpus, llmN, model);
        results.push(r);
        out.llm = r;
        md.push(
          `## Teaching + Quality and Safety: grounded answers (SciQ test sample)`,
          ``,
          `${r.questions} random SciQ test questions (seed 42), options shuffled. The retrieval agent fetches passages; the model (${r.model}) answers under the Teaching agent's grounding rules and cites a passage.`,
          ``,
          `| Metric | Value |`,
          `|---|---|`,
          `| Answer accuracy | ${pct(r.accuracy)} |`,
          `| Answers that cite a passage | ${pct(r.citationRate)} |`,
          `| Citations that point at a retrieved passage | ${pct(r.validCitationRate)} |`,
          `| Answers citing the gold support paragraph | ${pct(r.goldCitationRate)} |`,
          `| Failed calls | ${r.errors} |`,
          `| Median / p95 latency | ${r.latencyMs.median} ms / ${r.latencyMs.p95} ms |`,
          ``
        );
        // One model keeps the original file name; a comparison writes one file per model.
        save(llmModels.length > 1 ? `grounded-answers-${slug(model)}` : "grounded-answers");
      }
      if (results.length > 1) {
        out.comparison = results.map((r) => ({ ...r, examples: undefined }));
        md.push(
          `## Model comparison: grounded answers (SciQ test sample)`,
          ``,
          `Same ${llmN} SciQ test questions (seed 42), same retrieved passages and the same Teaching agent grounding rules for every model. Only the model changes.`,
          ``,
          `| Model | Accuracy | Cites a passage | Valid citations | Gold citations | Failed calls | Median latency | p95 latency |`,
          `|---|---|---|---|---|---|---|---|`,
          ...results.map(
            (r) =>
              `| ${r.model} | ${pct(r.accuracy)} | ${pct(r.citationRate)} | ${pct(r.validCitationRate)} | ${pct(r.goldCitationRate)} | ${r.errors} | ${r.latencyMs.median} ms | ${r.latencyMs.p95} ms |`
          ),
          ``
        );
        save("model-comparison");
      }
    }
    await prisma.material.deleteMany({ where: { userId: EVAL_USER } });
  }

}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
