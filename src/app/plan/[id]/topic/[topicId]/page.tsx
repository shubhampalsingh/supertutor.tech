"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Markdown } from "@/components/Markdown";
import { RewardNote } from "@/components/Reward";
import type { Reward } from "@/lib/habits";
import { ArrowRight, Check, ChevronLeft, Flag, HelpCircle, RotateCcw, ThumbsUp, X } from "lucide-react";

type Source = { ref: string; title: string; page: number | null; snippet: string };
type Msg = { role: "user" | "assistant"; content: string; sources?: Source[] };
type Mode = "lesson" | "reteach" | "quiz";
type TopicInfo = { id: string; title: string; summary: string; objectives: string[]; status: string; mastery: number };

export default function TopicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; topicId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { id, topicId } = use(params);
  const sp = use(searchParams);
  const router = useRouter();
  const initial: Mode = sp.mode === "quiz" ? "quiz" : sp.mode === "reteach" ? "reteach" : "lesson";
  const [mode, setMode] = useState<Mode>(initial);
  const [topic, setTopic] = useState<TopicInfo | null>(null);
  const [goal, setGoal] = useState("");
  // Bumped when the learner asks for a fresh explanation, so the lesson view
  // writes a new one instead of showing the saved one.
  const [fresh, setFresh] = useState(0);

  useEffect(() => {
    fetch(`/api/plans/${id}`)
      .then((r) => r.json())
      .then((d) => {
        setGoal(d.plan?.goal ?? "");
        setTopic(d.plan?.topics.find((t: TopicInfo) => t.id === topicId) ?? null);
      })
      .catch(() => {});
  }, [id, topicId]);

  function switchMode(m: Mode, regenerate = false) {
    if (regenerate) setFresh((n) => n + 1);
    setMode(m);
    router.replace(`/plan/${id}/topic/${topicId}?mode=${m}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="border-b border-line pt-8">
      <Link href={`/plan/${id}`} className="inline-flex max-w-full items-center gap-1 truncate text-sm text-slate-500 hover:text-ink">
        <ChevronLeft className="h-4 w-4 shrink-0" /> <span className="truncate">{goal || "Back to plan"}</span>
      </Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{topic?.title ?? "…"}</h1>
      {topic && <p className="mt-2 text-slate-600">{topic.summary}</p>}
      <div className="mt-6 flex gap-6" role="tablist">
        {(["lesson", "quiz"] as const).map((m) => (
          <button
            key={m}
            onClick={() => switchMode(m)}
            role="tab"
            aria-selected={mode === m || (m === "lesson" && mode === "reteach")}
            className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
              (mode === m || (m === "lesson" && mode === "reteach")) ? "border-brand text-ink" : "border-transparent text-slate-500 hover:text-ink"
            }`}
          >
            {m === "quiz" ? "Quiz" : "Lesson"}
          </button>
        ))}
      </div>
      </div>
      {mode === "quiz" ? (
        <TopicQuiz key="quiz" planId={id} topicId={topicId} onReteach={() => switchMode("reteach", true)} />
      ) : (
        <Lesson
          key={`${mode}-${fresh}`}
          planId={id}
          topicId={topicId}
          mode={mode}
          regenerate={fresh > 0 && mode === "reteach"}
          onQuiz={() => switchMode("quiz")}
          onReteach={() => switchMode("reteach", true)}
        />
      )}
    </div>
  );
}

function decodeSources(h: string | null): Source[] {
  if (!h) return [];
  try {
    const b64 = h.replace(/-/g, "+").replace(/_/g, "/");
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    return JSON.parse(json);
  } catch {
    return [];
  }
}

function Lesson({
  planId,
  topicId,
  mode,
  regenerate,
  onQuiz,
  onReteach,
}: {
  planId: string;
  topicId: string;
  mode: "lesson" | "reteach";
  /** Skip the saved lesson and write a new one. */
  regenerate: boolean;
  onQuiz: () => void;
  onReteach: () => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<Source | null>(null);
  const [feedbackSent, setFeedbackSent] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const started = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  const run = useCallback(
    async (kind: "lesson" | "reteach" | "followup", history: Msg[]) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/plans/${planId}/topics/${topicId}/teach`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: kind,
            lessonId: kind === "followup" ? lessonId ?? undefined : undefined,
            messages: kind === "followup" ? history : [],
          }),
        });
        if (!res.ok || !res.body) {
          const d = await res.json().catch(() => ({}));
          setError(d.error ?? "That didn't go through. Try again.");
          return;
        }
        const sources = decodeSources(res.headers.get("x-sources"));
        if (kind !== "followup") {
          setLessonId(res.headers.get("x-lesson-id"));
          setSavedAt(null);
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let text = "";
        setMsgs([...history, { role: "assistant", content: "", sources }]);
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += dec.decode(value, { stream: true });
          setMsgs([...history, { role: "assistant", content: text, sources }]);
        }
      } catch {
        setError("Connection dropped. Check your internet and try again.");
      } finally {
        setBusy(false);
      }
    },
    [planId, topicId, lessonId]
  );

  // Show the saved lesson when there is one; write a new one only when there
  // is nothing saved yet or the learner asked for a fresh explanation.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    type Saved = { id: string; content: string; sources: Source[]; messages: Msg[]; createdAt: string };
    const load: Promise<{ lesson: Saved | null }> = regenerate
      ? Promise.resolve({ lesson: null })
      : fetch(`/api/plans/${planId}/topics/${topicId}/teach?mode=${mode}`)
          .then((r) => (r.ok ? r.json() : { lesson: null }))
          .catch(() => ({ lesson: null }));
    load.then(({ lesson: saved }) => {
      if (saved) {
        setLessonId(saved.id);
        setSavedAt(saved.createdAt);
        setMsgs([{ role: "assistant", content: saved.content, sources: saved.sources }, ...(saved.messages ?? [])]);
      }
      setLoading(false);
      if (!saved) run(mode, []);
    });
  }, [mode, run, regenerate, planId, topicId]);

  function rewrite() {
    if (busy) return;
    setMsgs([]);
    setFeedbackSent(null);
    run(mode, []);
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length]);

  function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    const history: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(history);
    run("followup", history);
  }

  async function sendFeedback(kind: "error" | "unclear" | "helpful" | "not_helpful", excerpt: string) {
    let note: string | undefined;
    if (kind === "error") {
      note = window.prompt("What looks wrong? (optional)") ?? undefined;
    }
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicId, kind, note, excerpt: excerpt.slice(0, 4000) }),
    }).catch(() => {});
    setFeedbackSent(kind === "error" ? "Thanks. We saved your report and will use it to improve this lesson." : "Thanks, noted.");
    if (kind === "unclear") onReteach();
  }

  return (
    <div className="mt-6">
      {savedAt && msgs.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>
            Saved {mode === "reteach" ? "explanation" : "lesson"} from{" "}
            {new Date(savedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
          </span>
          <button onClick={rewrite} disabled={busy} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-medium">
            <RotateCcw className="h-3.5 w-3.5" /> Write a new version
          </button>
        </div>
      )}
      {mode === "reteach" && (
        <div className="notice mb-4">
          A fresh angle on this topic, focused on the parts your last quiz flagged. Different examples, smaller steps.
        </div>
      )}
      {(loading || busy) && msgs.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Loading the lesson…</p>}
      <div className="space-y-4">
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="bubble-user ml-auto max-w-[85%] px-4 py-2.5">
              {m.content}
            </div>
          ) : (
            <div key={i} className="card p-6 leading-relaxed">
              {m.content ? (
                <Markdown
                  text={m.content}
                  onCite={(r) => setOpenSource(m.sources?.find((s) => s.ref === r) ?? null)}
                />
              ) : (
                <span className="text-sm text-slate-500">Reading your materials and writing the lesson…</span>
              )}
              {m.sources && m.sources.length > 0 && m.content && (
                <details className="mt-5 rounded-lg border border-line bg-slate-50 p-3 text-sm">
                  <summary className="cursor-pointer font-medium text-slate-700">Sources from your materials ({m.sources.length})</summary>
                  <ul className="mt-2 space-y-2">
                    {m.sources.map((s) => (
                      <li key={s.ref}>
                        <span className="font-medium">[{s.ref}]</span> {s.title}
                        {s.page ? `, p. ${s.page}` : ""}
                        <div className="text-slate-600">“{s.snippet}…”</div>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {m.sources && m.sources.length === 0 && m.content && !busy && (
                <p className="mt-3 text-xs text-slate-500">
                  Nothing in your uploaded materials covered this topic, so this lesson uses general knowledge. Add your notes to the plan for cited lessons.
                </p>
              )}
              {i === msgs.length - 1 && m.content && !busy && (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4 text-sm">
                  <button onClick={() => sendFeedback("helpful", m.content)} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-medium">
                    <ThumbsUp className="h-3.5 w-3.5" /> Helpful
                  </button>
                  <button onClick={() => sendFeedback("unclear", m.content)} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-medium">
                    <HelpCircle className="h-3.5 w-3.5" /> Explain it another way
                  </button>
                  <button onClick={() => sendFeedback("error", m.content)} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-medium">
                    <Flag className="h-3.5 w-3.5" /> Report an error
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>
      {feedbackSent && <p className="mt-2 text-sm text-success">{feedbackSent}</p>}
      {error && <p className="mt-3 font-medium text-danger">{error}</p>}

      {openSource && (
        <div className="card mt-4 p-4 text-sm">
          <div className="flex justify-between">
            <span className="font-medium">
              [{openSource.ref}] {openSource.title}
              {openSource.page ? `, page ${openSource.page}` : ""}
            </span>
            <button onClick={() => setOpenSource(null)} aria-label="Close source" className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-slate-600">“{openSource.snippet}…”</p>
        </div>
      )}

      <form onSubmit={ask} className="mt-6 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask anything about this topic…"
          className="input flex-1"
          disabled={busy}
        />
        <button disabled={busy || !input.trim()} className="btn-primary px-5 text-sm">Ask</button>
      </form>
      <div className="card mt-6 flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
        <div>
          <div className="font-medium">Think you&apos;ve got it?</div>
          <div className="text-sm text-slate-500">Five questions, about 3 minutes. Score 75% or more to master this topic.</div>
        </div>
        <button onClick={onQuiz} disabled={busy} className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm">
          Take the quiz <ArrowRight className="h-4 w-4" />
        </button>
      </div>
      <div ref={endRef} />
    </div>
  );
}

type QItem = { question: string; options: string[] };
type Result = {
  correct: boolean;
  picked: number;
  answerIndex: number;
  explanation: string;
  concept: string;
  source: { ref: string; title: string; page: number | null; snippet: string } | null;
};
type GradeResp = {
  score: number;
  /** Set when this is a saved attempt shown again, not one just submitted. */
  submittedAt?: string;
  total: number;
  results: Result[];
  outcome: { mastery: number; status: string; nextReviewAt: string; weakConcepts: string[]; decision: "advance" | "reteach" };
  nextStep: { kind: string; topicId?: string; title?: string; reason: string };
  reward?: Reward | null;
};

function TopicQuiz({ planId, topicId, onReteach }: { planId: string; topicId: string; onReteach: () => void }) {
  const router = useRouter();
  const [quiz, setQuiz] = useState<{ quizId: string; difficulty: string; createdAt?: string; questions: QItem[] } | null>(null);
  const [resumed, setResumed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<number[]>([]);
  const [grade, setGrade] = useState<GradeResp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const generate = useCallback(async () => {
    setBusy(true);
    setError(null);
    setGrade(null);
    setQuiz(null);
    setResumed(false);
    try {
      const res = await fetch(`/api/plans/${planId}/topics/${topicId}/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: 5 }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? "We couldn't write this quiz. Try again.");
      else {
        setQuiz(d);
        setAnswers(d.questions.map(() => -1));
      }
    } catch {
      setError("Connection dropped. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }, [planId, topicId]);

  // Pick up the topic's saved quiz (unanswered, or the last marked attempt)
  // and only write new questions when there is none.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch(`/api/plans/${planId}/topics/${topicId}/quiz`)
      .then((r) => (r.ok ? r.json() : { quiz: null }))
      .catch(() => ({ quiz: null }))
      .then((d: { quiz: { quizId: string; difficulty: string; createdAt: string; questions: QItem[] } | null; grade?: GradeResp | null }) => {
        setLoading(false);
        if (!d.quiz) {
          generate();
          return;
        }
        setQuiz(d.quiz);
        setResumed(true);
        if (d.grade) {
          setGrade(d.grade);
          setAnswers(d.grade.results.map((r) => r.picked));
        } else setAnswers(d.quiz.questions.map(() => -1));
        setLoading(false);
      });
  }, [generate, planId, topicId]);

  async function submit() {
    if (!quiz) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/plans/${planId}/topics/${topicId}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quizId: quiz.quizId, answers }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? "We couldn't mark that. Try again.");
      else {
        setGrade(d);
        router.refresh(); // update the streak in the header
      }
    } catch {
      setError("Connection dropped. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="mt-8 text-center text-slate-500">Loading your quiz…</p>;
  if (busy && !quiz) return <p className="mt-8 text-center text-slate-500">Writing 5 questions from your materials…</p>;
  if (error && !quiz) return (
    <div className="mt-8 text-center">
      <p className="font-medium text-danger">{error}</p>
      <button onClick={generate} className="btn-primary mt-3 px-5 py-2">Try again</button>
    </div>
  );
  if (!quiz) return null;

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
        <p>
          {quiz.questions.length} questions · <span className="capitalize">{quiz.difficulty}</span> difficulty, set by your current mastery
          {resumed && grade?.submittedAt
            ? ` · Your last attempt, submitted ${new Date(grade.submittedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
            : resumed && quiz.createdAt
              ? ` · Saved quiz from ${new Date(quiz.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
              : ""}
        </p>
        {!grade && resumed && (
          <button onClick={generate} disabled={busy} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-medium">
            <RotateCcw className="h-3.5 w-3.5" /> New questions
          </button>
        )}
      </div>
      {quiz.questions.map((q, i) => {
        const r = grade?.results[i];
        return (
          <div key={i} className="card p-5">
            <div className="flex gap-3 font-medium">
              <span className="tabular-nums text-slate-500">{i + 1}.</span>
              <span>{q.question}</span>
            </div>
            <div className="mt-3 grid gap-2">
              {q.options.map((o, j) => {
                const picked = answers[i] === j;
                let cls = "border-line hover:border-line-strong hover:bg-slate-50";
                let mark: React.ReactNode = String.fromCharCode(65 + j);
                let letter = "text-slate-500";
                if (r) {
                  if (j === r.answerIndex) {
                    cls = `border-success bg-success/5 ${picked ? "answer-correct" : ""}`;
                    letter = "text-success";
                    mark = <Check className="draw-check h-4 w-4" strokeWidth={3} aria-hidden />;
                  } else if (picked) {
                    cls = "border-danger bg-danger/5 answer-wrong";
                    letter = "text-danger";
                    mark = <X className="h-4 w-4" strokeWidth={3} aria-hidden />;
                  } else cls = "border-line opacity-60";
                } else if (picked) {
                  cls = "border-brand bg-brand-soft ring-1 ring-brand";
                  letter = "text-brand";
                }
                return (
                  <button
                    key={j}
                    disabled={!!grade}
                    aria-pressed={picked}
                    onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))}
                    className={`flex items-start gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors duration-150 disabled:cursor-default ${cls}`}
                  >
                    <span className={`flex w-4 shrink-0 justify-center pt-px font-semibold ${letter}`}>{mark}</span>
                    <span>{o}</span>
                  </button>
                );
              })}
            </div>
            {r && (
              <div className="animate-pop mt-3 rounded-lg border border-line bg-slate-50 p-3 text-sm leading-relaxed">
                <span className={`font-medium ${r.correct ? "text-success" : "text-danger"}`}>{r.correct ? "Correct." : "Not quite."}</span> {r.explanation}
                <div className="mt-1 text-xs text-slate-500">Concept: {r.concept}</div>
                {r.source && (
                  <div className="mt-2 text-xs text-slate-600">
                    From [{r.source.ref}] {r.source.title}
                    {r.source.page ? `, p. ${r.source.page}` : ""}: “{r.source.snippet.slice(0, 200)}…”
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      {!grade ? (
        <button onClick={submit} disabled={busy || answers.some((a) => a < 0)} className="btn-primary w-full py-2.5">
          {busy ? "Marking…" : answers.some((a) => a < 0) ? `${answers.filter((a) => a < 0).length} left to answer` : "Check my answers"}
        </button>
      ) : (
        <div className="card p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="label-caps">Result</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">
                {grade.score}/{grade.total}
              </div>
            </div>
            <div className="text-right">
              <div className="label-caps">Mastery estimate</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{Math.round(grade.outcome.mastery * 100)}%</div>
            </div>
          </div>
          {grade.submittedAt ? (
            <p className="mt-4 text-sm text-slate-700">
              {grade.outcome.status === "mastered" ? (
                <>
                  <span className="font-medium text-success">Topic mastered.</span> Next short review on{" "}
                  {new Date(grade.outcome.nextReviewAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}.
                </>
              ) : (
                <>
                  Not mastered yet.
                  {grade.outcome.weakConcepts.length ? ` Still to work on: ${grade.outcome.weakConcepts.join(", ")}.` : ""} Try a new set of questions when you are ready.
                </>
              )}
            </p>
          ) : grade.outcome.decision === "advance" ? (
            <p className="mt-4 text-sm text-slate-700">
              <span className="font-medium text-success">Topic mastered.</span> Nicely done. We&apos;ll bring it back for a short review on{" "}
              {new Date(grade.outcome.nextReviewAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}, just before you&apos;d start to forget it.
            </p>
          ) : (
            <p className="mt-4 text-sm text-slate-700">
              <span className="font-medium text-warning">Almost there.</span> Mistakes show exactly what to work on next.
              {grade.outcome.weakConcepts.length ? ` A fresh explanation of ${grade.outcome.weakConcepts.join(", ")} should close the gap.` : " A fresh explanation should close the gap."}
            </p>
          )}
          <div className="mt-4">
            <RewardNote reward={grade.reward} showToday={false} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
            {grade.outcome.decision === "reteach" && (
              <button onClick={onReteach} className="btn-primary px-4 py-2 text-sm">Explain it another way</button>
            )}
            {grade.nextStep.kind !== "done" && grade.nextStep.topicId && grade.nextStep.topicId !== topicId && (
              <Link href={`/plan/${planId}/topic/${grade.nextStep.topicId}?mode=${grade.nextStep.kind === "learn" ? "lesson" : grade.nextStep.kind === "reteach" ? "reteach" : "quiz"}`} className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm">
                Next: {grade.nextStep.title} <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            <button onClick={generate} className="btn-secondary px-4 py-2 text-sm">Try new questions</button>
            <Link href={`/history?topic=${topicId}`} className="btn-secondary px-4 py-2 text-sm">All attempts</Link>
            <Link href={`/plan/${planId}`} className="btn-secondary px-4 py-2 text-sm">Back to plan</Link>
          </div>
        </div>
      )}
    </div>
  );
}
