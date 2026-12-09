"use client";

import { useEffect, useState } from "react";
import { TraceView, type Run } from "@/components/TraceView";

export default function ActivityPage() {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/activity")
      .then(async (res) => {
        const d = await res.json();
        if (!res.ok) setError(res.status === 401 ? "Sign in to see agent activity." : d.error ?? "Couldn't load agent activity.");
        else setRuns(d.runs);
      })
      .catch(() => setError("Connection dropped. Check your internet and refresh."));
  }, []);

  return (
    <div className="pb-16">
      <div className="border-b border-line pt-8 pb-6">
        <p className="eyebrow">Agent activity</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Tutor, Solve, Practice and Flashcards</h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Each request runs through several agents. This page shows, step by step, which agent ran, what it received, what it
          produced and how long it took, including the passages taken from your files. Study plan activity is on each plan.
        </p>
      </div>
      {error ? (
        <p className="py-16 text-center text-slate-600">{error}</p>
      ) : runs === null ? (
        <p className="py-16 text-center text-slate-500">Loading agent activity…</p>
      ) : (
        <TraceView runs={runs} empty="Nothing here yet. Ask the tutor a question, or make a quiz or deck, and each agent step will show up here." />
      )}
    </div>
  );
}
