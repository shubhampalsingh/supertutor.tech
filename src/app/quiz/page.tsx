"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { StudyFiles } from "@/components/StudyFiles";
import { RewardNote } from "@/components/Reward";
import type { Reward } from "@/lib/habits";

type Question = {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
};
type Quiz = { quizId: string | null; title: string; questions: Question[] };

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default function QuizPage() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [materialIds, setMaterialIds] = useState<string[]>([]);
  const canGenerate = topic.trim().length >= 2 || materialIds.length > 0;
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [count, setCount] = useState(5);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [current, setCurrent] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (!canGenerate || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim(), materialIds, difficulty, count }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "We couldn't write that quiz. Try again, or narrow the topic.");
        return;
      }
      setQuiz(data);
      setCurrent(0);
      setPicked(null);
      setAnswers([]);
      setScore(0);
      setDone(false);
      setReward(null);
    } catch {
      setError("Connection dropped. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  function pick(i: number) {
    if (picked !== null || !quiz) return;
    setPicked(i);
    if (i === quiz.questions[current].answerIndex) setScore((s) => s + 1);
    setAnswers((a) => [...a, i]);
  }

  async function next() {
    if (!quiz) return;
    if (current + 1 < quiz.questions.length) {
      setCurrent((c) => c + 1);
      setPicked(null);
    } else {
      setDone(true);
      if (quiz.quizId) {
        fetch("/api/quiz/attempt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quizId: quiz.quizId,
            score, // score already includes the last answer (pick ran before next)
            total: quiz.questions.length,
            answers,
          }),
        })
          .then((r) => r.json())
          .then((d) => {
            setReward(d.reward ?? null);
            router.refresh();
          })
          .catch(() => {});
      }
    }
  }

  function retry() {
    setCurrent(0);
    setPicked(null);
    setAnswers([]);
    setScore(0);
    setDone(false);
    setReward(null);
  }

  // Move focus to the new question (or the result) so keyboard and screen reader users follow along.
  useEffect(() => {
    if (!quiz) return;
    (done ? resultRef : questionRef).current?.focus();
  }, [quiz, current, done]);

  // A to D (or 1 to 4) answers, Enter moves on.
  useEffect(() => {
    if (!quiz || done) return;
    const q = quiz.questions[current];
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (picked === null) {
        const k = e.key.toUpperCase();
        const idx = /^[1-9]$/.test(k) ? Number(k) - 1 : LETTERS.indexOf(k);
        if (idx >= 0 && idx < q.options.length) {
          e.preventDefault();
          pick(idx);
        }
      } else if (e.key === "Enter" && t?.tagName !== "BUTTON") {
        e.preventDefault();
        next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const q = quiz?.questions[current];
  const total = quiz?.questions.length ?? 0;
  const answered = current + (picked !== null ? 1 : 0);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Quick quiz"
        description="Questions on anything, ready in seconds, with an explanation after every answer. To track mastery topic by topic, quiz from a study plan."
      />

      {!quiz && (
        <form onSubmit={generate} className="card mt-6 space-y-5 p-5 sm:p-6">
          <div>
            <label htmlFor="quiz-topic" className="mb-1.5 block text-sm font-medium">
              What are you studying?
            </label>
            <input
              id="quiz-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={materialIds.length ? "Optional with files. For example: week 3 only" : "For example: SQL joins, or the causes of World War I"}
              className="input"
            />
          </div>
          <StudyFiles selected={materialIds} onChange={setMaterialIds} purpose="Pick your notes or slides and the questions come straight from them, each explanation pointing to its passage." />
          <div className="flex flex-wrap gap-x-6 gap-y-4">
            <div role="group" aria-labelledby="quiz-difficulty">
              <span id="quiz-difficulty" className="mb-1.5 block text-sm font-medium">
                Difficulty
              </span>
              <div className="flex gap-2">
                {(["easy", "medium", "hard"] as const).map((d) => (
                  <button
                    type="button"
                    key={d}
                    aria-pressed={difficulty === d}
                    onClick={() => setDifficulty(d)}
                    className="choice capitalize"
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div role="group" aria-labelledby="quiz-count">
              <span id="quiz-count" className="mb-1.5 block text-sm font-medium">
                Questions
              </span>
              <div className="flex gap-2">
                {[5, 8, 10].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={count === n}
                    onClick={() => setCount(n)}
                    className="choice tabular-nums"
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {error && (
            <div role="alert" className="notice">
              {error}
            </div>
          )}
          <button disabled={busy || !canGenerate} className="btn-primary inline-flex w-full items-center justify-center gap-2 py-2.5">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {busy ? "Writing your questions…" : "Start quiz"}
          </button>
          {!canGenerate && (
            <p className="-mt-2 text-center text-sm text-slate-500">Type a topic or pick a file to start.</p>
          )}
        </form>
      )}

      {quiz && !done && q && (
        <section className="card mt-6 p-5 sm:p-6" aria-label={quiz.title}>
          <div className="mb-3 flex items-baseline justify-between gap-4 text-sm text-slate-500">
            <span className="min-w-0 truncate font-medium text-slate-600">{quiz.title}</span>
            <span className="shrink-0 tabular-nums">
              Question {current + 1} of {total}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Quiz progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={answered}
            className="mb-5 h-1.5 overflow-hidden rounded-full bg-slate-100"
          >
            <div className="bar-fill h-full rounded-full bg-brand" style={{ width: `${(answered / total) * 100}%` }} />
          </div>

          <h2 ref={questionRef} tabIndex={-1} key={current} className="text-lg font-semibold leading-snug outline-none sm:text-xl">
            {q.question}
          </h2>

          <div className="mt-4 space-y-2" role="group" aria-label="Answers">
            {q.options.map((opt, i) => {
              const isAnswer = i === q.answerIndex;
              const isPick = i === picked;
              let style = "border-line bg-white hover:border-line-strong hover:bg-slate-50";
              let letter = "border-line-strong text-slate-600";
              let motion = "";
              if (picked !== null) {
                if (isAnswer) {
                  style = "border-success bg-success/5";
                  letter = "border-success bg-success text-white";
                  motion = isPick ? "answer-correct" : "";
                } else if (isPick) {
                  style = "border-danger bg-danger/5";
                  letter = "border-danger bg-danger text-white";
                  motion = "answer-wrong";
                } else {
                  style = "border-line bg-white opacity-60";
                }
              }
              return (
                <button
                  key={`${current}-${i}`}
                  onClick={() => pick(i)}
                  disabled={picked !== null}
                  aria-label={
                    picked === null
                      ? `${LETTERS[i]}. ${opt}`
                      : `${LETTERS[i]}. ${opt}${isAnswer ? ", correct answer" : isPick ? ", your answer, incorrect" : ""}`
                  }
                  className={`flex w-full items-center gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors duration-150 disabled:cursor-default ${style} ${motion}`}
                >
                  <span
                    aria-hidden
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm font-semibold transition-colors duration-150 ${letter}`}
                  >
                    {picked !== null && isAnswer ? (
                      <Check className="draw-check h-4 w-4" strokeWidth={3} />
                    ) : picked !== null && isPick ? (
                      <X className="h-4 w-4" strokeWidth={3} />
                    ) : (
                      LETTERS[i]
                    )}
                  </span>
                  <span className="min-w-0 flex-1">{opt}</span>
                </button>
              );
            })}
          </div>

          <div aria-live="polite">
            {picked !== null && (
              <div className="animate-pop mt-4 rounded-lg border border-line bg-slate-50 px-4 py-3 leading-relaxed text-slate-700">
                <span className={`font-semibold ${picked === q.answerIndex ? "text-success" : "text-danger"}`}>
                  {picked === q.answerIndex ? "Correct." : `Not quite. The answer is ${LETTERS[q.answerIndex]}.`}
                </span>{" "}
                {q.explanation}
              </div>
            )}
          </div>

          {picked !== null ? (
            <button onClick={next} className="btn-primary mt-4 w-full py-3">
              {current + 1 < total ? "Next question" : "See my score"}
            </button>
          ) : (
            <p className="mt-4 hidden text-center text-sm text-slate-500 sm:block">
              Press A to {LETTERS[q.options.length - 1]} to answer, then Enter to go on.
            </p>
          )}
        </section>
      )}

      {quiz && done && (
        <section className="card animate-pop mt-6 p-6 sm:p-8">
          <div className="text-center">
            <div className="label-caps">Your score</div>
            <h2 ref={resultRef} tabIndex={-1} className="mt-1 text-4xl font-semibold tracking-tight tabular-nums outline-none">
              {score} / {total}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-slate-600">
              {score === total
                ? "Full marks. You know this one."
                : score >= total * 0.7
                  ? "Strong result. One more round on the ones you missed and they'll stick."
                  : score >= total / 2
                    ? "Good foundation. Read through the ones you missed below, then try again."
                    : "Now you know where the gaps are, which is the useful part. Look over the answers below, then retry."}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                onClick={() => {
                  setQuiz(null);
                  setTopic("");
                }}
                className="btn-primary px-6 py-2.5"
              >
                New topic
              </button>
              <button onClick={retry} className="btn-secondary px-6 py-2.5">
                Retry these
              </button>
            </div>
          </div>

          {reward && (
            <div className="mt-6">
              <RewardNote reward={reward} />
            </div>
          )}

          {score < total && (
            <div className="mt-8 border-t border-line pt-6">
              <h3 className="text-base font-semibold">To review</h3>
              <ol className="mt-3 space-y-4">
                {quiz.questions.map((qq, i) =>
                  answers[i] === qq.answerIndex ? null : (
                    <li key={i} className="text-sm leading-relaxed">
                      <p className="font-medium text-ink">
                        <span className="tabular-nums text-slate-500">{i + 1}.</span> {qq.question}
                      </p>
                      <p className="mt-1 flex items-start gap-1.5 text-slate-600">
                        <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                        <span>
                          <span className="sr-only">Your answer: </span>
                          {qq.options[answers[i]] ?? "No answer"}
                        </span>
                      </p>
                      <p className="mt-0.5 flex items-start gap-1.5 text-slate-700">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                        <span>
                          <span className="sr-only">Correct answer: </span>
                          {qq.options[qq.answerIndex]}
                        </span>
                      </p>
                      <p className="mt-1 text-slate-600">{qq.explanation}</p>
                    </li>
                  )
                )}
              </ol>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
