"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ChevronDown, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";

type Question = {
  question: string;
  options: string[];
  correct: boolean;
  picked: number;
  answerIndex: number;
  explanation: string;
  concept: string;
  source: { ref: string; title: string; page: number | null; snippet: string } | null;
};
type Attempt = {
  id: string;
  createdAt: string;
  score: number;
  total: number;
  topic: string;
  difficulty: string;
  plan: { id: string; goal: string; topicId: string } | null;
  questions: Question[];
};

export default function HistoryPage() {
  return (
    <Suspense fallback={<p className="py-16 text-center text-slate-500">Loading your quiz history…</p>}>
      <HistoryForTopic />
    </Suspense>
  );
}

function HistoryForTopic() {
  const topicId = useSearchParams().get("topic");
  return <History key={topicId ?? "all"} topicId={topicId} />;
}

function History({ topicId }: { topicId: string | null }) {
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/history${topicId ? `?topicId=${encodeURIComponent(topicId)}` : ""}`)
      .then(async (res) => {
        const d = await res.json();
        if (!res.ok) setError(res.status === 401 ? "Sign in to see your quiz history." : d.error ?? "Couldn't load your quiz history.");
        else setAttempts(d.attempts);
      })
      .catch(() => setError("Connection dropped. Check your internet and refresh."));
  }, [topicId]);

  const totals = attempts?.reduce((s, a) => ({ score: s.score + a.score, total: s.total + a.total }), { score: 0, total: 0 });
  const filtered = topicId && attempts?.[0] ? attempts[0].topic : null;

  return (
    <div className="pb-16">
      <PageHeader
        title="Quiz history"
        description="Every quiz you have submitted, with your answers, the correct answers and the explanations. Open an attempt to review it."
      />
      {topicId && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <span>Showing attempts for {filtered ? <span className="font-medium text-ink">{filtered}</span> : "one topic"}.</span>
          <Link href="/history" className="text-brand hover:underline">Show all</Link>
        </div>
      )}
      {error ? (
        <p className="py-16 text-center text-slate-600">{error}</p>
      ) : attempts === null ? (
        <p className="py-16 text-center text-slate-500">Loading your quiz history…</p>
      ) : attempts.length === 0 ? (
        <div className="card mx-auto mt-10 max-w-md p-8 text-center text-slate-600">
          No submitted quizzes yet. Take a quiz on a plan topic or in Practice and your answers will be kept here.
        </div>
      ) : (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Quizzes submitted" value={String(attempts.length)} />
            <Stat label="Questions answered" value={String(totals!.total)} />
            <Stat label="Overall accuracy" value={`${totals!.total ? Math.round((totals!.score / totals!.total) * 100) : 0}%`} />
          </dl>
          <ul className="mt-6 space-y-3">
            {attempts.map((a) => (
              <AttemptRow key={a.id} attempt={a} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <dt className="label-caps">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</dd>
    </div>
  );
}

function AttemptRow({ attempt: a }: { attempt: Attempt }) {
  const [open, setOpen] = useState(false);
  const pct = a.total ? Math.round((a.score / a.total) * 100) : 0;
  return (
    <li className="card">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-4 p-4 text-left hover:bg-slate-50 sm:p-5"
      >
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{a.topic}</div>
          <div className="mt-0.5 truncate text-sm text-slate-500">
            {a.plan ? a.plan.goal : "Practice"} · <span className="capitalize">{a.difficulty}</span> ·{" "}
            {new Date(a.createdAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-lg font-semibold tabular-nums">
            {a.score}/{a.total}
          </div>
          <div className={`text-xs font-medium tabular-nums ${pct >= 75 ? "text-success" : pct >= 50 ? "text-warning" : "text-danger"}`}>{pct}%</div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line p-4 sm:p-5">
          {a.questions.map((q, i) => (
            <div key={i}>
              <div className="flex gap-3 font-medium">
                <span className="tabular-nums text-slate-500">{i + 1}.</span>
                <span>{q.question}</span>
              </div>
              <ul className="mt-2 grid gap-1.5 pl-7 text-sm">
                {q.options.map((o, j) => {
                  const isKey = j === q.answerIndex;
                  const isPick = j === q.picked;
                  return (
                    <li
                      key={j}
                      className={`flex items-start gap-2 rounded-md border px-3 py-1.5 ${
                        isKey ? "border-success bg-success/5" : isPick ? "border-danger bg-danger/5" : "border-line text-slate-600"
                      }`}
                    >
                      <span className={`flex w-4 shrink-0 justify-center pt-px font-semibold ${isKey ? "text-success" : isPick ? "text-danger" : "text-slate-400"}`}>
                        {isKey ? <Check className="h-4 w-4" strokeWidth={3} aria-label="Correct answer" /> : isPick ? <X className="h-4 w-4" strokeWidth={3} aria-label="Your answer" /> : String.fromCharCode(65 + j)}
                      </span>
                      <span>
                        {o}
                        {isPick && <span className="ml-2 text-xs text-slate-500">Your answer</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-2 pl-7 text-sm leading-relaxed text-slate-700">
                <span className={`font-medium ${q.correct ? "text-success" : "text-danger"}`}>{q.correct ? "Correct." : q.picked < 0 ? "Not answered." : "Not quite."}</span> {q.explanation}
                {q.concept && <div className="mt-1 text-xs text-slate-500">Concept: {q.concept}</div>}
                {q.source && (
                  <div className="mt-1 text-xs text-slate-600">
                    From [{q.source.ref}] {q.source.title}
                    {q.source.page ? `, p. ${q.source.page}` : ""}
                  </div>
                )}
              </div>
            </div>
          ))}
          {a.plan && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4 text-sm">
              <Link href={`/plan/${a.plan.id}/topic/${a.plan.topicId}?mode=lesson`} className="btn-secondary px-3 py-1.5 font-medium">Open lesson</Link>
              <Link href={`/plan/${a.plan.id}/topic/${a.plan.topicId}?mode=quiz`} className="btn-secondary px-3 py-1.5 font-medium">Go to topic quiz</Link>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
