import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  ArrowRight,
  Award,
  Check,
  Flame,
  BookOpenCheck,
  Camera,
  FileText,
  Layers,
  ListChecks,
  MessagesSquare,
  Quote,
  RefreshCw,
  ShieldCheck,
  Target,
} from "lucide-react";

const pillars = [
  {
    icon: Target,
    title: "A plan for your exact goal",
    desc: "Tell it what you need to learn, how much time you have and your deadline. You get a topic-by-topic roadmap, in the right order, in about 30 seconds.",
  },
  {
    icon: FileText,
    title: "Taught from your own notes",
    desc: "Upload your lecture slides, notes or syllabus. Every lesson and quiz answer points to the exact page it came from, so you can trust what you're learning.",
  },
  {
    icon: RefreshCw,
    title: "Always knows what's next",
    desc: "Short quizzes measure what stuck. Get it and you move on. Miss something and it's explained a new way, then brought back for review before you forget it.",
  },
];

const steps = [
  { n: "01", title: "Set a goal", desc: "An exam, a module or a skill. Add a deadline if you have one." },
  { n: "02", title: "Add your notes", desc: "Slides, PDFs, Word files or a syllabus. Optional, but lessons get sharper." },
  { n: "03", title: "Learn, then quiz", desc: "A focused lesson, then five questions to lock it in." },
  { n: "04", title: "Come back tomorrow", desc: "Today shows your next step, reviews due and your streak." },
];

const habits = [
  { icon: Target, title: "A small daily goal", desc: "30 XP, about one lesson and a quiz. Easy to hit on a busy day." },
  { icon: Flame, title: "Streaks with a rest day", desc: "Missing one day never resets your streak. Life happens." },
  { icon: RefreshCw, title: "Reviews at the right moment", desc: "Topics and flashcards return just before you'd forget them." },
  { icon: Award, title: "Progress you can see", desc: "Mastery per topic, levels and milestones that only go up." },
];

const tools = [
  { href: "/tutor", icon: MessagesSquare, title: "Tutor", desc: "Stuck on something? Work it out together, one hint at a time." },
  { href: "/solve", icon: Camera, title: "Solve from a photo", desc: "Snap a problem and see every step, explained." },
  { href: "/quiz", icon: ListChecks, title: "Quick quiz", desc: "Five questions on anything, with instant feedback." },
  { href: "/flashcards", icon: Layers, title: "Flashcards", desc: "Cards that come back just before you'd forget them." },
];

function TodayPreview() {
  const week = [true, true, false, true, true, true, false];
  return (
    <div className="card overflow-hidden" aria-hidden>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <div>
          <div className="label-caps">Today</div>
          <div className="text-sm font-semibold">Good evening, Priya</div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-medium">
          <Flame className="h-3.5 w-3.5 text-warning" /> 12
        </span>
      </div>
      <div className="px-5 py-4">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Up next · about 5 min</div>
        <div className="mt-1 font-semibold">Review: Normalisation and 3NF</div>
        <p className="mt-0.5 text-sm text-slate-600">A quick review now locks this in for the long term.</p>
        <span className="btn-primary mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm">
          Start review <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line bg-slate-50 px-5 py-3.5">
        <div className="flex gap-1.5">
          {week.map((on, i) => (
            <span
              key={i}
              className={`flex h-6 w-6 items-center justify-center rounded-full ${
                on ? "bg-brand text-white" : i === 6 ? "border border-dashed border-brand/60" : "bg-slate-200"
              }`}
            >
              {on && <Check className="h-3 w-3" />}
            </span>
          ))}
        </div>
        <div className="text-right text-xs text-slate-500">
          <div className="font-medium text-ink">18 of 30 XP</div>
          daily goal
        </div>
      </div>
    </div>
  );
}

function ProductPreview() {
  const topics = [
    { t: "Variables and data types", m: 92, s: "Mastered", c: "text-success bg-success/10" },
    { t: "Control flow and loops", m: 64, s: "Needs practice", c: "text-warning bg-warning/10" },
    { t: "Functions and scope", m: 0, s: "Up next", c: "text-slate-600 bg-slate-100" },
  ];
  return (
    <div className="card overflow-hidden" aria-hidden>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <div>
          <div className="label-caps">Study plan</div>
          <div className="text-sm font-semibold">Python for data analysis</div>
        </div>
        <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">1 of 6 mastered</span>
      </div>
      <ul className="divide-y divide-line">
        {topics.map((x) => (
          <li key={x.t} className="px-5 py-3.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">{x.t}</span>
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${x.c}`}>{x.s}</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand" style={{ width: `${x.m}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t border-line bg-slate-50 px-5 py-4 text-sm">
        <div className="flex items-start gap-2 text-slate-700">
          <Quote className="mt-0.5 h-4 w-4 shrink-0 text-info" />
          <p>
            A <span className="font-medium">for</span> loop repeats a block once per item in a sequence
            <span className="ml-1 rounded bg-info/10 px-1 text-xs font-semibold text-info">S2</span>
          </p>
        </div>
        <div className="mt-1.5 pl-6 text-xs text-slate-500">Lecture 3 notes, page 4</div>
      </div>
    </div>
  );
}

export default async function Home() {
  // Returning learners go straight to their day.
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div>
      <section className="grid items-center gap-12 pt-16 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
        <div>
          <p className="label-caps text-brand">Your personal tutor</p>
          <h1 className="mt-3 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Know exactly what to study today. Remember it on exam day.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
            SuperTutor turns your goal into a plan, teaches each topic from your own course notes, and checks
            what stuck with quick quizzes. Fifteen focused minutes a day is enough to stay on track.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/plan" className="btn-primary inline-flex items-center gap-2 px-5 py-2.5">
              Build my plan <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/tutor" className="btn-secondary inline-flex items-center px-5 py-2.5">
              Ask the tutor
            </Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Free to start. Try the tutor without an account, or sign in with Google to save your plan and streak.
          </p>
        </div>
        <ProductPreview />
      </section>

      <section className="border-t border-line py-16">
        <div className="grid gap-8 md:grid-cols-3">
          {pillars.map(({ icon: Icon, title, desc }) => (
            <div key={title}>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold">{title}</h2>
              <p className="mt-2 leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-line py-16">
        <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <li key={s.n} className="card p-5">
              <div className="font-mono text-sm text-slate-500">{s.n}</div>
              <div className="mt-2 font-semibold">{s.title}</div>
              <p className="mt-1 text-sm text-slate-600">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>


      <section className="border-t border-line py-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1fr]">
          <div>
            <p className="label-caps text-brand">A habit that sticks</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Open it, see your next step, done in fifteen minutes.</h2>
            <p className="mt-3 leading-relaxed text-slate-600">
              No deciding what to revise. Every day, Today lines up the one thing that moves you forward most: a review
              before you forget, a gap to close, or the next new topic.
            </p>
            <ul className="mt-5 space-y-3 text-sm">
              {habits.map(({ icon: Icon, title, desc }) => (
                <li key={title} className="flex gap-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                  <span>
                    <span className="font-medium">{title}.</span> <span className="text-slate-600">{desc}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <TodayPreview />
        </div>
      </section>

      <section className="border-t border-line py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Quick help, any time</h2>
            <p className="mt-1 text-slate-600">Use them on their own, or alongside your plan.</p>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tools.map(({ href, icon: Icon, title, desc }) => (
            <Link key={href} href={href} className="card group p-5 transition-colors hover:border-slate-300">
              <Icon className="h-5 w-5 text-slate-500 group-hover:text-brand" />
              <div className="mt-3 font-semibold">{title}</div>
              <p className="mt-1 text-sm text-slate-600">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t border-line py-16">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex gap-4">
            <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-success" />
            <div>
              <h2 className="text-lg font-semibold">Answers you can check</h2>
              <p className="mt-2 leading-relaxed text-slate-600">
                Answers about your course show their source. If your notes don&apos;t cover something, SuperTutor says
                so. Spot a mistake or want it explained differently? One tap.
              </p>
            </div>
          </div>
          <div className="flex gap-4">
            <BookOpenCheck className="mt-1 h-6 w-6 shrink-0 text-brand" />
            <div>
              <h2 className="text-lg font-semibold">Built for understanding, not shortcuts</h2>
              <p className="mt-2 leading-relaxed text-slate-600">
                For assessed work, SuperTutor explains, quizzes and gives feedback. It won&apos;t write it for you. Your
                goals and files are yours, and you can delete them at any time.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="card mt-4 flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">What are you studying for?</h2>
          <p className="mt-1 text-slate-600">Set your goal now and your first lesson is ready in a minute.</p>
        </div>
        <Link href="/plan" className="btn-primary inline-flex items-center gap-2 px-5 py-2.5">
          Build my plan <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
