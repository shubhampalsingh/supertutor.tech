"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { TraceView, type Run } from "@/components/TraceView";

type TraceData = { plan: { id: string; goal: string }; runs: Run[] };

export default function TracePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<TraceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/plans/${id}/trace`)
      .then(async (res) => {
        const d = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(d.error ?? "Couldn't load agent activity.");
        else setData(d);
      })
      .catch(() => !cancelled && setError("Connection dropped. Check your internet and refresh."));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) return <p className="py-16 text-center text-slate-600">{error}</p>;
  if (!data) return <p className="py-16 text-center text-slate-500">Loading agent activity…</p>;

  return (
    <div className="pb-16">
      <div className="border-b border-line pt-8 pb-6">
        <Link href={`/plan/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink">
          <ChevronLeft className="h-4 w-4" /> Back to plan
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Agent activity</h1>
        <p className="mt-1 font-medium text-slate-700">{data.plan.goal}</p>
        <p className="mt-2 max-w-3xl text-slate-600">
          Each request runs through several agents. This page shows, step by step, which agent ran, what it received, what it produced and how long it took.
        </p>
      </div>

      <TraceView runs={data.runs} empty="No agent activity recorded for this plan yet." />
    </div>
  );
}
