import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  ArrowRight,
  Camera,
  Check,
  FileText,
  Flame,
  Layers,
  ListChecks,
  MessagesSquare,
  RotateCcw,
} from "lucide-react";

/*
 * Landing page. Kind: software (an AI study tutor). Main action: Build my study plan.
 * Look: DESIGN.md (slate, one blue, Inter). Motion: only the quiz answer in the hero,
 * marked once on load; nothing moves on scroll.
 * Every frame below is the product's own UI rebuilt in HTML, with content written for
 * the page (no real learner data, names or quotes).
 */

const PRIMARY = { href: "/plan", label: "Build my study plan" };

/** Window chrome around a piece of real product UI. */
function AppFrame({ path, label, children }: { path: string; label: string; children: React.ReactNode }) {
  return (
    <figure
      role="img"
      aria-label={label}
      className="min-w-0 overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-12px_rgba(15,23,42,0.12)]"
    >
      <div aria-hidden className="flex h-9 items-center gap-3 border-b border-line bg-slate-50 px-3">
        <span className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        </span>
        <span className="mx-auto truncate rounded-md bg-white px-3 py-0.5 text-xs text-slate-500 ring-1 ring-line">
          supertutor.tech{path}
        </span>
        <span className="w-[46px] shrink-0" />
      </div>
      <div aria-hidden>{children}</div>
    </figure>
  );
}

/** Hero: a topic quiz question from a study plan, marked once as the page loads. */
function QuizFrame() {
  const options = [
    "It adds a primary key to every table",
    "Every non-key column depends only on the key",
    "It removes all foreign keys",
    "Each table holds a single row",
  ];
  return (
    <AppFrame
      path="/plan/databases/topic/3nf"
      label="A SuperTutor topic quiz on third normal form, with the correct answer marked and an explanation citing lecture slides"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-4 text-sm text-slate-500">
          <span className="font-medium text-slate-600">Normalisation and 3NF</span>
          <span className="tabular-nums">Question 2 of 5</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-[40%] rounded-full bg-brand" />
        </div>
        <p className="mt-5 text-lg font-semibold leading-snug">What does third normal form require?</p>
        <div className="mt-4 space-y-2">
          {options.map((o, i) => {
            const right = i === 1;
            return (
              <div
                key={o}
                className={`flex items-center gap-3 rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm ${right ? "hero-pick" : "hero-dim"}`}
              >
                <span
                  className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line-strong text-sm font-semibold text-slate-600 ${right ? "hero-pick-letter" : ""}`}
                >
                  {right ? (
                    <>
                      <span className="hero-letter">B</span>
                      <Check className="hero-check absolute h-4 w-4 text-white" strokeWidth={3} />
                    </>
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </span>
                {o}
              </div>
            );
          })}
        </div>
        <div className="hero-explain mt-4 rounded-lg border border-line bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
          <span className="font-semibold text-success">Correct.</span> In 3NF every non-key column depends on the key, the
          whole key and nothing but the key.
          <span className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
            <span className="rounded bg-info/10 px-1 font-semibold text-info">S2</span> Week 4 lecture slides, page 11
          </span>
        </div>
      </div>
    </AppFrame>
  );
}

/** A lesson paragraph with its citation chip and the passage it came from. */
function LessonFrame() {
  return (
    <AppFrame
      path="/plan/python/topic/loops"
      label="A SuperTutor lesson on loops, with a source tag that opens the passage from the learner's lecture notes"
    >
      <div className="grid sm:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 p-5 text-sm leading-relaxed text-slate-700 sm:p-6">
          <p className="text-base font-semibold text-ink">Control flow and loops</p>
          <p className="mt-3">
            A <code className="rounded bg-slate-100 px-1 text-[13px]">for</code> loop runs its block once for each item in a
            sequence, so the number of passes is fixed before it starts{" "}
            <span className="rounded bg-info/10 px-1 text-xs font-semibold text-info ring-1 ring-info/40">S2</span>.
          </p>
          <p className="mt-3">
            A <code className="rounded bg-slate-100 px-1 text-[13px]">while</code> loop checks its condition before every pass
            and stops when it turns false <span className="rounded bg-info/10 px-1 text-xs font-semibold text-info">S3</span>.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-ink px-4 py-3 text-[13px] leading-relaxed text-slate-100">
            {"for mark in marks:\n    total += mark"}
          </pre>
        </div>
        <div className="border-t border-line bg-slate-50 p-5 text-sm sm:border-t-0 sm:border-l">
          <div className="flex items-center gap-2 font-medium text-ink">
            <FileText className="h-4 w-4 text-info" /> Lecture 3 notes
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Page 4 · passage S2</div>
          <p className="mt-3 rounded-md border border-line bg-white p-3 leading-relaxed text-slate-700">
            The for statement iterates over the items of any sequence, in the order that they appear in the sequence.
          </p>
        </div>
      </div>
    </AppFrame>
  );
}

/** The study plan after a quiz: mastery per topic and the decision that follows. */
function PlanFrame() {
  const topics = [
    { t: "Variables and data types", m: 92, s: "Mastered", c: "text-success bg-success/10" },
    { t: "Control flow and loops", m: 58, s: "Explain again", c: "text-warning bg-warning/10" },
    { t: "Functions and scope", m: 0, s: "Up next", c: "text-slate-600 bg-slate-100" },
    { t: "Lists and dictionaries", m: 0, s: "Not started", c: "text-slate-600 bg-slate-100" },
  ];
  return (
    <AppFrame
      path="/plan/python"
      label="A SuperTutor study plan showing mastery per topic and the decision to explain loops again"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">Python for data analysis</div>
          <div className="text-xs text-slate-500">Exam on 14 January · 6 topics</div>
        </div>
        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">1 of 6 mastered</span>
      </div>
      <ul className="divide-y divide-line">
        {topics.map((x) => (
          <li key={x.t} className="px-5 py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-medium">{x.t}</span>
              <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${x.c}`}>{x.s}</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${x.m >= 80 ? "bg-success" : "bg-brand"}`} style={{ width: `${x.m}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-start gap-3 border-t border-line bg-slate-50 px-5 py-4 text-sm">
        <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <div>
          <div className="font-medium text-ink">Loops: 3 of 5 correct, mastery 58%</div>
          <div className="mt-0.5 text-slate-600">Missed: while conditions. Next: the same idea with a worked example.</div>
        </div>
      </div>
    </AppFrame>
  );
}

/** The Today page: one next step, the daily goal and the week. */
function TodayFrame() {
  const week = ["M", "T", "W", "T", "F", "S", "S"];
  const active = [true, true, false, true, true, true, false];
  return (
    <AppFrame
      path="/dashboard"
      label="The SuperTutor Today page with the next review, an 18 of 30 XP daily goal and a 12 day streak"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div className="text-sm font-semibold">Good evening</div>
        <span className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-medium tabular-nums">
          <Flame className="h-3.5 w-3.5 text-warning" /> 12 day streak
        </span>
      </div>
      <div className="p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <RotateCcw className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="font-semibold">Review: Normalisation and 3NF</div>
            <div className="text-sm text-slate-500">Review · about 5 min · Databases</div>
          </div>
        </div>
        <span className="btn-primary mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-sm">
          Start review <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="grid gap-4 border-t border-line bg-slate-50 px-5 py-4 sm:grid-cols-2">
        <div>
          <div className="flex justify-between text-xs">
            <span className="font-medium text-ink">Daily goal</span>
            <span className="tabular-nums text-slate-500">18 of 30 XP</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-200">
            <div className="h-full w-[60%] rounded-full bg-brand" />
          </div>
        </div>
        <div className="flex justify-between gap-1">
          {week.map((d, i) => (
            <span key={i} className="flex flex-col items-center gap-1 text-xs text-slate-500">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full ${
                  active[i] ? "bg-brand text-white" : i === 6 ? "border border-dashed border-brand/60" : "bg-slate-200"
                }`}
              >
                {active[i] && <Check className="h-3 w-3" />}
              </span>
              {d}
            </span>
          ))}
        </div>
      </div>
    </AppFrame>
  );
}

const tools = [
  { href: "/tutor", icon: MessagesSquare, title: "Talk a problem through", desc: "The tutor asks a question back and gives one hint at a time." },
  { href: "/solve", icon: Camera, title: "Solve from a photo", desc: "Photograph a homework problem and get each step numbered and explained." },
  { href: "/quiz", icon: ListChecks, title: "Quiz any topic", desc: "Five to ten questions with an explanation after every answer." },
  { href: "/flashcards", icon: Layers, title: "Review with flashcards", desc: "Cards come back on a spaced schedule you set with Again, Got it or Easy." },
];

/** A full-width section that takes one screen under the 56px header on desktop. */
function Screen({ id, band, children }: { id: string; band?: boolean; children: React.ReactNode }) {
  return (
    <section
      id={id}
      className={`mx-[calc(50%-50vw)] px-4 py-20 sm:px-6 lg:flex lg:min-h-[calc(100svh-3.5rem)] lg:items-center lg:py-24 ${band ? "bg-white" : ""}`}
    >
      <div className="mx-auto w-full max-w-6xl">{children}</div>
    </section>
  );
}

export default async function Home() {
  // Returning learners go straight to their day.
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="-mb-20">
      {/* Hero: alone on the first screen. */}
      <section className="grid items-center gap-12 pt-12 pb-16 lg:min-h-[calc(100svh-3.5rem)] lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-12">
        <div className="hero-enter">
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl lg:text-[3.5rem]">
            A study tutor that teaches from your own course notes
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
            Upload your slides and notes, set an exam date, and SuperTutor builds the plan, teaches each topic with page
            references and quizzes you on what stuck. About 15 minutes a day.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={PRIMARY.href} className="btn-primary inline-flex items-center gap-2 px-5 py-3">
              {PRIMARY.label} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/tutor" className="btn-secondary inline-flex items-center px-5 py-3">
              Try the tutor
            </Link>
          </div>
          <p className="mt-5 text-sm text-slate-500">
            Free to start. Reads PDF, Word, .txt and .md files up to 4 MB each. The tutor works without an account.
          </p>
        </div>
        <QuizFrame />
      </section>

      <Screen id="sources" band>
        <div className="grid items-center gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Lessons that cite your lecture notes</h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-600">
              Each claim carries a source tag. Open it and the passage from your file appears beside the lesson, page number
              included. When your notes don&apos;t cover something, the tutor says so.
            </p>
          </div>
          <LessonFrame />
        </div>
      </Screen>

      <Screen id="plan">
        <div className="grid items-center gap-12 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
          <div className="order-2 min-w-0 lg:order-1">
            <PlanFrame />
          </div>
          <div className="order-1 lg:order-2">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">A plan that adjusts after every quiz</h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-600">
              Score well and the topic is marked mastered and scheduled for review. Miss a concept and you get it explained a
              different way before moving on. Every decision is logged on the plan&apos;s activity page.
            </p>
          </div>
        </div>
      </Screen>

      <Screen id="today" band>
        <div className="grid items-center gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">The Today page picks your next step</h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-600">
              A review that is due, a gap to close or the next topic, in that order. The daily goal is 30 XP, about one lesson
              and a quiz, and one missed day never resets a streak.
            </p>
          </div>
          <TodayFrame />
        </div>
      </Screen>

      <Screen id="tools">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Four tools for quick questions</h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-600">
          Use them on their own or next to a plan. For assessed work they explain and give feedback, and won&apos;t write it
          for you.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tools.map(({ href, icon: Icon, title, desc }) => (
            <Link key={href} href={href} className="card group flex flex-col p-5 transition-colors hover:border-line-strong">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="mt-4 font-semibold group-hover:text-brand">{title}</span>
              <span className="mt-1 text-sm leading-relaxed text-slate-600">{desc}</span>
            </Link>
          ))}
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-line pt-10 sm:flex-row sm:items-center">
          <div>
            <p className="text-2xl font-semibold tracking-tight">Your first lesson is ready a minute after you set a goal.</p>
            <p className="mt-1 text-slate-600">Sign in with Google to save the plan, your files and your streak.</p>
          </div>
          <Link href={PRIMARY.href} className="btn-primary inline-flex shrink-0 items-center gap-2 px-5 py-3">
            {PRIMARY.label} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </Screen>
    </div>
  );
}
