"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signInWithGoogle } from "@/lib/actions";
import { useRouter } from "next/navigation";
import { ChevronRight, FileText, Loader2, Upload, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ACCEPT_ATTR, MAX_FILE_BYTES, MAX_FILE_LABEL, MAX_PLAN_DOCS, SUPPORTED_LABEL, detectKind } from "@/lib/uploads";

type PlanRow = {
  id: string;
  goal: string;
  targetDate: string | null;
  topicCount: number;
  mastered: number;
  nextStep: { kind: string; title?: string; reason: string };
};

type DocState = {
  key: string;
  name: string;
  status: "reading" | "ready" | "error";
  error?: string;
  doc?: { title: string; kind: "pdf" | "docx" | "text"; pages: string[]; truncated: boolean };
};

function docChars(d: DocState): number {
  return d.doc ? d.doc.pages.reduce((n, p) => n + p.length, 0) : 0;
}

function formatChars(n: number): string {
  return n < 1000 ? `${n} chars` : `${Math.round(n / 1000)}k chars`;
}

const LEVELS = ["beginner", "some experience", "intermediate", "advanced"] as const;
const STYLES = ["examples", "analogies", "step-by-step", "concise summaries"] as const;

const EXAMPLE_GOALS = [
  "Pass my CN7050 Intelligent Systems exam",
  "Get confident with SQL joins and subqueries",
  "Revise A-level organic chemistry mechanisms",
  "Learn Python for data analysis",
];

export default function PlansPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<PlanRow[] | null>(null);
  const [signedIn, setSignedIn] = useState(true);
  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("beginner");
  const [hours, setHours] = useState(4);
  const [targetDate, setTargetDate] = useState("");
  const [style, setStyle] = useState<(typeof STYLES)[number]>("examples");
  const [syllabus, setSyllabus] = useState("");
  const [showSyllabus, setShowSyllabus] = useState(false);
  const [docs, setDocs] = useState<DocState[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const reading = docs.some((d) => d.status === "reading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/plans")
      .then(async (r) => {
        if (r.status === 401) {
          setSignedIn(false);
          return;
        }
        const d = await r.json();
        setPlans(d.plans ?? []);
      })
      .catch(() => setPlans([]));
  }, []);

  function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    const room = MAX_PLAN_DOCS - docs.filter((d) => d.status !== "error").length;
    files.forEach((file, i) => {
      const key = `${file.name}-${file.size}-${Date.now()}-${i}`;
      if (i >= room) {
        setDocs((ds) => [...ds, { key, name: file.name, status: "error", error: `You can attach up to ${MAX_PLAN_DOCS} files.` }]);
        return;
      }
      if (!detectKind(file.name, file.type)) {
        setDocs((ds) => [...ds, { key, name: file.name, status: "error", error: `Not supported. Use ${SUPPORTED_LABEL}.` }]);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setDocs((ds) => [...ds, { key, name: file.name, status: "error", error: `Over ${MAX_FILE_LABEL}. Split it or upload a smaller copy.` }]);
        return;
      }
      setDocs((ds) => [...ds, { key, name: file.name, status: "reading" }]);
      const form = new FormData();
      form.append("file", file);
      fetch("/api/materials/extract", { method: "POST", body: form })
        .then(async (r) => {
          const d = await r.json().catch(() => ({}));
          setDocs((ds) =>
            ds.map((x) =>
              x.key !== key
                ? x
                : r.ok
                  ? { ...x, status: "ready", doc: d.document }
                  : { ...x, status: "error", error: d.error ?? "Couldn't read this file." }
            )
          );
        })
        .catch(() =>
          setDocs((ds) => ds.map((x) => (x.key === key ? { ...x, status: "error", error: "Upload failed. Try again." } : x)))
        );
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (busy || reading || goal.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: goal.trim(),
          level,
          hoursPerWeek: hours,
          targetDate: targetDate || null,
          style,
          syllabus: syllabus.trim() || undefined,
          documents: docs.flatMap((d) =>
            d.status === "ready" && d.doc ? [{ title: d.doc.title, kind: d.doc.kind, pages: d.doc.pages }] : []
          ),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "We couldn't build that plan. Try again in a moment.");
        return;
      }
      router.push(`/plan/${data.id}`);
    } catch {
      setError("Connection dropped. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <div className="card mx-auto mt-16 max-w-md p-8 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to build your plan</h1>
        <p className="mt-2 text-slate-600">
          Your plan, notes, streak and progress are saved to your account, so you can pick up exactly where you left off.
        </p>
        <form action={signInWithGoogle.bind(null, "/plan")} className="mt-5">
          <button className="btn-primary px-5 py-2.5 text-sm">Sign in with Google</button>
        </form>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="What are you working towards?"
        description="Describe your goal and get a topic-by-topic roadmap in about 30 seconds. Each topic is taught from your notes, checked with a short quiz, and the plan adjusts as you go."
      />

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_420px]">
      <section className="order-2 lg:order-1">
      <h2 className="font-semibold">Your plans</h2>
      {plans === null ? (
        <p className="mt-3 text-sm text-slate-500">Loading…</p>
      ) : plans.length === 0 ? (
        <div className="card mt-3 border-dashed p-6 text-sm">
          <p className="font-medium text-ink">Your first plan is one sentence away.</p>
          <p className="mt-1 text-slate-600">Pick an example to see how it works, or write your own goal in the form.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {EXAMPLE_GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGoal(g)}
                className="rounded-md border border-line bg-white px-3 py-1.5 text-left text-sm text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul className="card mt-3 divide-y divide-line">
          {plans.map((p) => (
            <li key={p.id}>
              <Link href={`/plan/${p.id}`} className="group flex items-center gap-4 px-5 py-4 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium">{p.goal}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {p.mastered}/{p.topicCount} mastered
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${p.topicCount ? (p.mastered / p.topicCount) * 100 : 0}%` }}
                    />
                  </div>
                  <p className="mt-2 truncate text-sm text-slate-500">
                    {p.nextStep.title ? (
                      <>
                        Up next: <span className="text-slate-700">{p.nextStep.title}</span>
                      </>
                    ) : (
                      p.nextStep.reason
                    )}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-500" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      </section>

      <form onSubmit={create} className="card order-1 space-y-4 p-6 lg:order-2">
        <h2 className="font-semibold">New plan</h2>
        <p className="-mt-2 text-sm text-slate-500">Only the goal is required. Everything else sharpens the plan.</p>
        <label className="block">
          <span className="text-sm font-medium">Your goal</span>
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="For example: pass my CN7050 Intelligent Systems exam"
            className="input mt-1.5"
            maxLength={300}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Where you are now</span>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])}
              className="input mt-1.5 capitalize"
            >
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Explain things with</span>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as (typeof STYLES)[number])}
              className="input mt-1.5 capitalize"
            >
              {STYLES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Hours a week</span>
            <input
              type="number"
              min={1}
              max={60}
              value={hours}
              onChange={(e) => setHours(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
              className="input mt-1.5"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Deadline (optional)</span>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="input mt-1.5"
            />
          </label>
        </div>
        <div>
          <span className="text-sm font-medium">Your course notes (optional)</span>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
            Add your syllabus, learning outcomes or lecture slides. The plan follows them, and every lesson and quiz
            cites them. {SUPPORTED_LABEL}, up to {MAX_FILE_LABEL} each, {MAX_PLAN_DOCS} files at most.
          </p>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
            }}
            className={`mt-2 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-4 text-center text-sm transition-colors ${
              dragging ? "border-brand bg-blue-50" : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"
            }`}
          >
            <Upload className="h-4 w-4 text-slate-500" />
            <span className="font-medium text-slate-700">Upload files</span>
            <span className="text-xs text-slate-500">or drag them here</span>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPT_ATTR}
              onChange={(e) => e.target.files && addFiles(e.target.files)}
              className="sr-only"
            />
          </label>
          {docs.length > 0 && (
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {docs.map((d) => (
                <li key={d.key} className="flex items-start gap-2 px-3 py-2 text-sm">
                  {d.status === "reading" ? (
                    <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-slate-500" />
                  ) : (
                    <FileText className={`mt-0.5 h-4 w-4 shrink-0 ${d.status === "error" ? "text-danger" : "text-slate-500"}`} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{d.name}</div>
                    <div className={`text-xs ${d.status === "error" ? "text-danger" : "text-slate-500"}`}>
                      {d.status === "reading"
                        ? "Reading…"
                        : d.status === "error"
                          ? d.error
                          : `${formatChars(docChars(d))} read${d.doc?.truncated ? ", long file shortened" : ""}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocs((ds) => ds.filter((x) => x.key !== d.key))}
                    aria-label={`Remove ${d.name}`}
                    className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-danger"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {showSyllabus ? (
            <textarea
              value={syllabus}
              onChange={(e) => setSyllabus(e.target.value)}
              rows={5}
              maxLength={20000}
              aria-label="Syllabus or learning outcomes text"
              placeholder="Paste topic lists, module outcomes or exam objectives"
              className="input mt-2"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowSyllabus(true)}
              className="mt-2 text-sm font-medium text-brand hover:underline"
            >
              Or paste text
            </button>
          )}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button disabled={busy || reading || goal.trim().length < 3} className="btn-primary w-full py-2.5">
          {busy ? "Building your plan, about 30 seconds…" : reading ? "Reading your files…" : "Build my plan"}
        </button>
      </form>

      </div>
    </div>
  );
}
