# Product

<!-- impeccable:product-schema 1 -->

<!-- Written from the repository, the README and the owner's design brief of 9 Dec 2026. Lines marked (inferred) were not confirmed in an interview and should be checked. -->

## Platform

web

## Users

Students who study from their own course materials: notes, slides and PDFs from a class. The README says "students of every age"; the current copy and the CN7050 coursework context point at university and secondary-school learners working toward an exam or a deadline (inferred). They come back for a few minutes a day, often on a laptop between classes or on a phone (inferred).

## Product Purpose

SuperTutor turns a study goal into a plan built from the learner's own files, teaches each topic with citations to those files, checks what stuck with quizzes and flashcards, and tells the learner what to study next. Success is a learner who studies a little every day and whose mastery estimate rises topic by topic.

## Positioning

The tutor answers from the learner's own uploaded material and cites the passage ([S1], [S2]) instead of answering from general knowledge. A team of agents (planner, teaching, assessment, orchestrator) decides whether to move on, re-explain or schedule revision, and every step is visible in an activity trace.

## Operating Context

- Daily loop on the Today page (`/dashboard`): due reviews, the next plan topic, XP toward a daily goal, streak and milestones.
- Study plans (`/plan`), Tutor chat (`/tutor`), photo problem Solve (`/solve`), Practice quizzes (`/quiz`), Flashcards with spaced repetition (`/flashcards`).
- Agent activity trace (`/activity`, `/plan/[id]/trace`). The trace is evidence for the CN7050 coursework report due 16 Dec 2026 and must keep working.
- Guests get a small daily limit; Google sign-in unlocks more and saves history.

## Capabilities and Constraints

- Next.js 16 App Router, Tailwind v4, tokens in `src/app/globals.css`, icons from lucide-react, Inter via `next/font`.
- Agents can run on Claude, OpenAI or Gemini models per role; the UI must not assume a provider.
- Uploads: PDF, .docx, .txt, .md up to 4 MB each.
- Terminology in the UI: "Today", "Study plans", "Tutor", "Solve", "Practice", "Flashcards", "XP", "streak", "mastery".

## Brand Commitments

- Calm and professional, chosen by the owner on 9 Dec 2026: slate neutrals, one blue, Inter.
- No emoji, no gradients, no exclamation marks in copy.
- Motion and delight only where feedback teaches: quiz answers, flashcard flips, streak and XP updates.

## Evidence on Hand

- No testimonials, user counts, school logos or press. Do not invent any.
- Real product UI can be shown (screens of the app itself). SciQ evaluation results live in `eval/`.

## Product Principles

1. The learner's own material comes first; every claim can point to its source.
2. Feedback is immediate and explains why, at the moment of the answer.
3. A few focused minutes a day beat a long session; the UI always says what to do next.
4. Show the work: agent decisions are inspectable, never hidden.

## Accessibility & Inclusion

WCAG 2.1 AA as the floor (inferred). Learners of every age means readable type, 4.5:1 text contrast, keyboard access and a reduced-motion alternative for every animation.
