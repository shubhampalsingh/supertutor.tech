# 🦸 SuperTutor — supertutor.tech

A playful AI tutor for students of every age, powered by Claude.

**Features**

- 🗺️ **Personal learning plan (agentic loop)** — enter a goal, level, weekly hours and target date; the planner builds a roadmap, the tutor teaches each topic from your own uploaded notes with citations, topic quizzes update a mastery estimate, and the orchestrator decides whether you move on, get a different explanation, or revise later.
- 📚 **Study materials** — upload PDFs, Word (.docx), .txt or .md notes (up to 4 MB each, under Vercel's 4.5 MB request limit). They are validated, split into passages and indexed with Postgres full-text search; lessons and quiz explanations cite them as [S1], [S2]…
- 🧩 **Knowledge-gap tracking** — recurring mistakes are tracked per concept and shown on the plan and dashboard, with spaced revision dates.
- 💬 **AI Chat Tutor** — Socratic, adaptive tutoring that guides students to answers instead of handing them over. Subject modes, streaming responses, saved history for signed-in users.
- 📸 **Photo Problem Solver** — snap a homework problem, get a numbered step-by-step walkthrough (Claude vision), then ask follow-ups.
- 🎯 **Quiz Generator** — instant multiple-choice quizzes on any topic with friendly explanations; scores are saved.
- 🃏 **Flashcards** — auto-generated decks with lightweight SM-2 spaced repetition (Again / Good / Easy).
- 🔥 **Progress** — XP, daily streaks, usage meters, and recent quiz results on the dashboard.
- 🔐 **Auth & free tier** — works instantly for guests (small daily limit), Google sign-in unlocks bigger limits + saved history. Limits are in `src/lib/limits.ts`.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind v4 · NextAuth v5 (Google) · Prisma + Postgres · Claude API (`claude-opus-5-5` by default) with optional OpenAI and Google Gemini models per agent through the Vercel AI SDK · `unpdf` for PDF text extraction.

---

## Local development

```bash
npm install
cp .env.example .env        # then fill in the values (see below)
npx prisma db push          # creates tables in your Postgres DB
npm run dev                 # http://localhost:3000
```

## Environment variables

| Variable | Where to get it |
|---|---|
| `ANTHROPIC_API_KEY` | https://platform.claude.com → API keys |
| `ANTHROPIC_MODEL` | *(optional)* defaults to `claude-opus-5-5`; use `claude-sonnet-5-5` for cheaper high-volume traffic |
| `ANTHROPIC_FALLBACK_MODEL` | *(optional)* model the API retries on if the main model declines a request; defaults to `claude-opus-4-8` |
| `AI_MODEL` | *(optional)* default model for every agent as `provider:model`, see [Choosing models](#choosing-models). Unset means Claude via `ANTHROPIC_MODEL` |
| `AI_MODEL_<ROLE>` | *(optional)* model for one agent, e.g. `AI_MODEL_QUIZ=google:gemini-3.8-flash` |
| `OPENAI_API_KEY` | *(only for `openai:` models)* https://platform.openai.com/api-keys |
| `GOOGLE_GENERATIVE_AI_API_KEY` | *(only for `google:` models)* https://aistudio.google.com/apikey |
| `AI_GATEWAY_API_KEY` | *(only for `gateway:` models)* Vercel → AI Gateway → API keys. Not needed on Vercel deployments, which authenticate with OIDC |
| `DATABASE_URL` | Free Postgres from [Neon](https://neon.tech) (or Vercel Postgres / Supabase) |
| `AUTH_SECRET` | `npx auth secret` or `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → OAuth client (Web). Add redirect URIs: `https://supertutor.tech/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google` |

## Choosing models

Claude is the default and nothing changes unless you set a variable. Each agent role reads `AI_MODEL_<ROLE>`, then `AI_MODEL`, then falls back to Claude (`ANTHROPIC_MODEL`, default `claude-opus-5-5`).

| Role | `AI_MODEL_…` | Used by |
|---|---|---|
| `planner` | `AI_MODEL_PLANNER` | Learning Planner agent (create plan) |
| `teaching` | `AI_MODEL_TEACHING` | Teaching agent (lesson, re-explain, follow-up) and the grounded-answer eval |
| `assessment` | `AI_MODEL_ASSESSMENT` | Assessment agent (topic quizzes) |
| `tutor` | `AI_MODEL_TUTOR` | /tutor chat |
| `solve` | `AI_MODEL_SOLVE` | /solve photo problems (needs a vision model) |
| `quiz` | `AI_MODEL_QUIZ` | /quiz standalone quizzes |
| `flashcards` | `AI_MODEL_FLASHCARDS` | /flashcards decks |

A model is written `provider:model`:

| Provider | Example | Key |
|---|---|---|
| `anthropic` | `anthropic:claude-sonnet-5-5` | `ANTHROPIC_API_KEY` |
| `openai` | `openai:gpt-5.4`, `openai:gpt-5.4-mini` | `OPENAI_API_KEY` |
| `google` | `google:gemini-3.8-flash`, `google:gemini-3.5-flash-lite` | `GOOGLE_GENERATIVE_AI_API_KEY` |
| `gateway` | `gateway:openai/gpt-5.4`, `gateway:google/gemini-3.8-flash` | `AI_GATEWAY_API_KEY` (or Vercel OIDC) |

Example: Claude for planning and teaching, a cheap Gemini model for quizzes and flashcards:

```bash
AI_MODEL_QUIZ=google:gemini-3.8-flash
AI_MODEL_FLASHCARDS=google:gemini-3.8-flash
AI_MODEL_ASSESSMENT=google:gemini-3.8-flash
```

How it works (`src/lib/agents/llm.ts`, `src/lib/ai/models.ts`): Claude models use the Anthropic SDK as before (JSON-schema structured outputs, effort levels, server-side refusal fallback). Other providers go through the [Vercel AI SDK](https://ai-sdk.dev) with the same JSON schemas and prompts; the agent's effort level maps to the SDK's `reasoning` setting. Grounding rules, citation checks and the agent trace are the same for every provider, and each trace step records which model ran. A route returns a clear error if the chosen provider's key is missing. The server-side refusal fallback is Claude only.

## Deploy to Vercel + supertutor.tech

1. Push this repo to GitHub and import it at https://vercel.com/new.
2. Add all the environment variables above in Vercel → Project → Settings → Environment Variables.
3. Deploy. The Prisma client is generated automatically on install.
4. Run the schema against your production DB once: `npx prisma db push` (with the production `DATABASE_URL` in your shell), or use Neon's SQL editor.
5. Point the domain: Vercel → Project → Settings → Domains → add `supertutor.tech`, then set the DNS records Vercel shows you at your registrar (usually an `A` record to `76.76.21.21` and `CNAME www → cname.vercel-dns.com`).
6. Update the Google OAuth redirect URI to the production domain.

## Agent architecture (Week 2 design → code)

Everything runs as Next.js route handlers. The LLM does language work; application code does scoring, scheduling and permissions.

| Agent in the design | Where it lives |
|---|---|
| Orchestrator / Learning Coordinator | `chooseNextStep()` in `src/lib/agents/progress.ts`, called by the plan and grade routes |
| Learner Profiling | stated goal/level/time/style feed `buildPlan()`; quiz history feeds mastery and weak concepts |
| Study Material Retrieval | `src/lib/agents/retrieval.ts` (validation, PDF text extraction, chunking, Postgres full-text search) |
| Learning Planner | `src/lib/agents/planner.ts` |
| Teaching | `src/lib/agents/teaching.ts` + `api/plans/[id]/topics/[topicId]/teach` (lesson, re-explain, follow-up) |
| Assessment | `src/lib/agents/assessment.ts` (LLM writes questions; `gradeQuiz()` scores in code) |
| Progress and Revision | `applyAssessment()` / `nextReviewDate()` in `src/lib/agents/progress.ts` |
| Quality and Safety | grounding rules in `teaching.ts`, citation checks in `assessment.ts`, learner error reports via `api/feedback` |

Your files on Tutor, Solve, Practice and Flashcards: signed-in learners can upload files to a personal library (`/api/materials`, same validate, extract and index pipeline) and tick up to 5 on each page. Tutor grounds answers in passages matching the message, Solve uses them for the course's methods and notation, Practice and Flashcards write questions and cards from them (small files are sent whole, larger ones as best matches plus an even spread). Each run is traced against the user and shown at `/activity`. Plan retrieval only uses that plan's own materials.

Syllabus upload: the New plan form also takes up to 5 syllabus, module outcome or lecture note files. Each file is read on its own (`POST /api/materials/extract`, nothing stored), the planner builds topics from the text and tags each topic with the sources it used, and the files are then indexed as the plan's materials so lessons and quizzes cite them. Pasting text still works.

Learning loop: goal → plan → upload materials → lesson (cites sources) → topic quiz → grade → update mastery/weak concepts/review date → next step (advance, re-explain, or revise).

Learners control their data: plans and materials can be deleted from the plan page (deletes cascade to topics and indexed passages). All plan routes check ownership by user id.

## Agent activity (trace)

Every agent step in the learning loop is recorded in the `AgentTrace` table: which agent ran, what it received, what it produced and how long it took. Open **Agent activity** on a plan (`/plan/[id]/trace`) to see each workflow run (create plan, upload material, lesson, re-explanation, quiz, grade) step by step. Recording lives in `src/lib/agents/trace.ts`; a failed trace write never breaks the request.

After pulling this change, run `npx prisma db push` once against each database (local and production) to create the table.

## Evaluation

`npm run eval` evaluates the retrieval agent on the SciQ dataset and the progress agent's mastery decisions with a seeded learner simulation, using the app's own agent code. `npm run eval -- --llm 100` adds a grounded-answering test that needs an API key, and `--models a,b,c` runs it for several models on the same questions to compare them. Method, dataset split and metrics are in [`eval/README.md`](eval/README.md); results in [`eval/results/`](eval/results/).

## Notes

- Guests are rate-limited via a signed cookie; signed-in users via the `UsageDay` table. Tune limits in `src/lib/limits.ts`.
- All AI calls live in `src/app/api/{chat,quiz,flashcards}/route.ts`; prompts in `src/lib/anthropic.ts`.
- Chat streams plain text chunks; the client reads them incrementally (`src/components/Chat.tsx`).
