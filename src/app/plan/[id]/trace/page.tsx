"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

type Step = { seq: number; agent: string; action: string; input: unknown; output: unknown; durationMs: number; at: string };
type Run = { runId: string; workflow: string; topic: string | null; startedAt: string; steps: Step[] };
type TraceData = { plan: { id: string; goal: string }; runs: Run[] };

const WORKFLOW: Record<string, string> = {
  create_plan: "Create learning plan",
  upload_material: "Upload study material",
  lesson: "Lesson",
  reteach: "Re-explanation",
  followup: "Follow-up question",
  quiz: "Topic quiz",
  grade: "Grade quiz and adapt",
};

const AGENT_CLS: Record<string, string> = {
  Orchestrator: "bg-slate-900 text-white",
  "Learner Profiling": "bg-violet-50 text-violet-800 ring-1 ring-violet-200",
  "Study Material Retrieval": "bg-sky/10 text-sky ring-1 ring-sky/20",
  "Learning Planner": "bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200",
  Teaching: "bg-brand/10 text-brand ring-1 ring-brand/20",
  Assessment: "bg-sunny/10 text-sunny ring-1 ring-sunny/20",
  "Progress and Revision": "bg-mint/10 text-mint ring-1 ring-mint/20",
  "Quality and Safety": "bg-rose-50 text-rose-800 ring-1 ring-rose-200",
};

function Json({ value }: { value: unknown }) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return (
    <pre className="max-h-96 overflow-auto rounded-lg border border-line bg-slate-50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800">
      {text}
    </pre>
  );
}

function ms(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${n} ms`;
}

export default function TracePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<TraceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/plans/${id}/trace`)
      .then(async (res) => {
        const d = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(d.error ?? "Couldn't load agent activity.");
        else setData(d);
      })
      .catch(() => !cancelled && setError("Connection problem."));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) return <p className="py-16 text-center text-slate-600">{error}</p>;
  if (!data) return <p className="py-16 text-center text-slate-500">Loading agent activity…</p>;

  const run = data.runs.find((r) => r.runId === selected) ?? data.runs[0];

  return (
    <div className="pb-16">
      <div className="border-b border-line pt-8 pb-6">
        <Link href={`/plan/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink">
          <ChevronLeft className="h-4 w-4" /> Back to plan
        </Link>
        <p className="eyebrow mt-3">Agent activity</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{data.plan.goal}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Each request runs through several agents. This page shows, step by step, which agent ran, what it received, what it produced and how long it took.
        </p>
      </div>

      {data.runs.length === 0 ? (
        <p className="py-16 text-center text-slate-500">No agent activity recorded for this plan yet.</p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
          <nav aria-label="Workflow runs" className="space-y-1.5">
            {data.runs.map((r) => {
              const active = r.runId === run.runId;
              return (
                <button
                  key={r.runId}
                  onClick={() => setSelected(r.runId)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    active ? "border-brand bg-white shadow-sm" : "border-transparent hover:border-line hover:bg-white"
                  }`}
                >
                  <div className="font-medium">{WORKFLOW[r.workflow] ?? r.workflow}</div>
                  {r.topic && <div className="truncate text-xs text-slate-600">{r.topic}</div>}
                  <div className="text-xs text-slate-400">
                    {new Date(r.startedAt).toLocaleString()} · {r.steps.length} steps
                  </div>
                </button>
              );
            })}
          </nav>

          <section aria-label="Agent steps">
            <div className="card p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  {WORKFLOW[run.workflow] ?? run.workflow}
                  {run.topic && <span className="font-normal text-slate-500"> · {run.topic}</span>}
                </h2>
                <span className="font-mono text-xs text-slate-400">run {run.runId.slice(0, 8)}</span>
              </div>
              <ol className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                {run.steps.map((s, i) => (
                  <li key={s.seq} className="flex items-center gap-1.5">
                    {i > 0 && <span className="text-slate-400">→</span>}
                    <span className={`rounded-md px-2 py-0.5 font-medium ${AGENT_CLS[s.agent] ?? "bg-slate-100 text-slate-700"}`}>{s.agent}</span>
                  </li>
                ))}
              </ol>
            </div>

            <ol className="mt-4 space-y-4">
              {run.steps.map((s, i) => (
                <li key={s.seq} id={`step-${i + 1}`} className="card p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{i + 1}</span>
                    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${AGENT_CLS[s.agent] ?? "bg-slate-100 text-slate-700"}`}>{s.agent}</span>
                    <span className="font-medium">{s.action}</span>
                    <span className="ml-auto text-xs text-slate-400">{ms(s.durationMs)}</span>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div>
                      <h3 className="eyebrow mb-1.5">Input</h3>
                      <Json value={s.input} />
                    </div>
                    <div>
                      <h3 className="eyebrow mb-1.5">Output</h3>
                      <Json value={s.output} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
