# Evaluation

`npm run eval` measures how well SuperTutor's agents do their jobs, using the app's own agent code (not copies of it). Each part writes its tables to `eval/results/<part>.md` (ready to paste into the report) and raw numbers to `eval/results/<part>.json`. The committed `progress` and `retrieval` results come from a run on 8 December 2026.

```bash
npm run eval                        # retrieval + progress simulation, no API key needed
npm run eval -- --only progress     # simulation only, no database needed
npm run eval -- --only retrieval    # retrieval only
npm run eval -- --llm 100           # also grounded answering on 100 test questions (needs the model's API key)
npm run eval -- --only llm --llm 100 --model openai:gpt-5.4
npm run eval -- --only llm --llm 100 --models anthropic:claude-opus-5-5,openai:gpt-5.4,google:gemini-3.8-flash
```

Grounded answering uses the Teaching agent's configured model (`AI_MODEL_TEACHING`, then `AI_MODEL`, then `ANTHROPIC_MODEL`) unless `--model` or `--models` names one. Model specs are `provider:model`, as in the app (see the main README). Each model needs its provider's key, and a model without one is skipped with a note.

With `--models`, every model gets the same questions (seed 42), the same retrieved passages and the same grounding prompt, so only the model changes. Each model writes `eval/results/grounded-answers-<model>.md/.json`, and a side-by-side table goes to `eval/results/model-comparison.md/.json`. `--only llm` skips the retrieval and progress parts but still indexes the corpus, so it needs the database.

It needs `DATABASE_URL` pointing at a Postgres database with the schema pushed (`npx prisma db push`). A local database is best: the retrieval run indexes about 13,000 passages under its own `eval-user` and deletes them when it finishes.

## Dataset

**SciQ** (Welbl, Liu and Gardner, 2017): 13,679 crowdsourced science exam questions, each with one correct answer, three distractors and (for 89% of them) the paragraph that supports the answer. Licence CC BY-NC 3.0. It is downloaded from the Allen Institute for AI on first run into `eval/data/` (not committed).

It fits SuperTutor because each item is exactly what the app handles: a study passage (what a learner uploads), a question about it, and a multiple-choice answer key.

| Split | Questions | With support paragraph | Use in this evaluation |
|---|---|---|---|
| Train | 11,679 (85%) | 10,481 | Support paragraphs indexed as distractor passages, so retrieval has to find the right paragraph among 12,241 |
| Validation | 1,000 (7.5%) | 887 | Choosing settings (retrieval depth k, mastery threshold) |
| Test | 1,000 (7.5%) | 884 | Final reported figures |

No model is trained or fine-tuned. SuperTutor uses a pre-trained LLM (Claude by default; OpenAI or Google Gemini can be configured per agent) for language tasks and rule-based application code for scoring, mastery and scheduling, so "training" here means choosing settings on validation data and reporting on held-out test data.

## Preprocessing and encoding

Done by the app's retrieval agent (`src/lib/agents/retrieval.ts`) exactly as for a learner's upload:

1. **Validation**: size 1 B to 10 MB, allowed type or extension, `%PDF` signature check for PDFs.
2. **Text extraction**: page by page for PDFs (`unpdf`), so citations keep page numbers.
3. **Cleaning**: remove null bytes, collapse runs of spaces and tabs, collapse 3+ blank lines.
4. **Chunking**: 1,200-character chunks with 200 characters of overlap, broken at a space; chunks under 40 characters dropped.
5. **Encoding for search**: Postgres `to_tsvector('english', …)`: lower-casing, English stop-word removal and Snowball stemming, giving a sparse lexical vector per chunk.
6. **Query encoding**: the query is lower-cased, punctuation removed, words of 3+ letters kept (up to 24), OR-ed together and parsed with `websearch_to_tsquery('english', …)`. Results ranked with `ts_rank`.

For the LLM agents, inputs are encoded as structured prompts and outputs are constrained with JSON Schema (structured outputs), then validated in code.

## What is measured

| Agent | Test | Metrics |
|---|---|---|
| Study Material Retrieval | Each validation/test question is a query; a hit means the gold support paragraph is returned | Hit@1, 3, 5, 6, 10; MRR@10; latency |
| Progress and Revision + Orchestrator | 2,000 simulated learners (1,000 validation, 1,000 test) with a hidden ability; four 5-question quizzes each; the app's `updateMastery()` and pass rule decide mastered or revise | Accuracy, precision, recall, F1 and confusion matrix (positive = truly mastered, ability >= 0.75), per quiz taken; threshold sweep on validation |
| Teaching + Quality and Safety (optional, needs API key) | Random SciQ test questions answered from retrieved passages under the Teaching agent's grounding rules | Answer accuracy, citation rate, valid citation rate, gold citation rate, latency; optionally compared across models with `--models` |
| Assessment (scoring) | Deterministic code (`gradeQuiz`), so the same answers always get the same score | Covered by design; no LLM in scoring |

All randomness is seeded, so every run gives the same numbers.
