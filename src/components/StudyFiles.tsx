"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, FileText, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { ACCEPT_ATTR, MAX_FILE_BYTES, MAX_FILE_LABEL, MAX_SELECTED_FILES, SUPPORTED_LABEL, detectKind } from "@/lib/uploads";

type LibraryFile = { id: string; title: string; kind: string; chars: number };
type Pending = { key: string; name: string; error?: string };

function formatChars(n: number): string {
  return n < 1000 ? `${n} chars` : `${Math.round(n / 1000)}k chars`;
}

/**
 * The learner's own files (syllabus, notes, slides) for the standalone tools.
 * Uploads go through the same validate, extract and index pipeline as plan
 * materials; the page's agent uses the files that are ticked.
 */
export function StudyFiles({
  selected,
  onChange,
  purpose,
  collapsible = false,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  /** One line on how this page's agent uses the files. */
  purpose: string;
  /** Start as a one-line bar that opens on click (for chat pages). */
  collapsible?: boolean;
}) {
  const [files, setFiles] = useState<LibraryFile[] | null>(null);
  const [signedIn, setSignedIn] = useState(true);
  const [pending, setPending] = useState<Pending[]>([]);
  const [open, setOpen] = useState(!collapsible);
  const fileRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    fetch("/api/materials")
      .then(async (r) => {
        if (r.status === 401) {
          setSignedIn(false);
          return;
        }
        const d = await r.json();
        setFiles(d.files ?? []);
      })
      .catch(() => setFiles([]));
  }, []);

  function toggle(id: string) {
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (selected.length < MAX_SELECTED_FILES) onChange([...selected, id]);
  }

  async function upload(list: FileList) {
    for (const [i, file] of Array.from(list).entries()) {
      const key = `${file.name}-${Date.now()}-${i}`;
      if (!detectKind(file.name, file.type)) {
        setPending((p) => [...p, { key, name: file.name, error: `Not supported. Use ${SUPPORTED_LABEL}.` }]);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setPending((p) => [...p, { key, name: file.name, error: `Over ${MAX_FILE_LABEL}. Split it or upload a smaller copy.` }]);
        continue;
      }
      setPending((p) => [...p, { key, name: file.name }]);
      const form = new FormData();
      form.append("file", file);
      try {
        const r = await fetch("/api/materials", { method: "POST", body: form });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          setPending((p) => p.map((x) => (x.key === key ? { ...x, error: d.error ?? "Couldn't read this file." } : x)));
          continue;
        }
        setPending((p) => p.filter((x) => x.key !== key));
        setFiles((f) => [d.file, ...(f ?? [])]);
        // New uploads are used straight away, up to the limit.
        const cur = selectedRef.current;
        if (cur.length < MAX_SELECTED_FILES) {
          selectedRef.current = [...cur, d.file.id];
          onChange(selectedRef.current);
        }
      } catch {
        setPending((p) => p.map((x) => (x.key === key ? { ...x, error: "That upload didn't go through. Try again." } : x)));
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function remove(f: LibraryFile) {
    if (!window.confirm(`Remove “${f.title}”? It will no longer be cited.`)) return;
    const r = await fetch(`/api/materials/${f.id}`, { method: "DELETE" });
    if (r.ok) {
      setFiles((fs) => (fs ?? []).filter((x) => x.id !== f.id));
      onChange(selected.filter((x) => x !== f.id));
    }
  }

  if (!signedIn) {
    return (
      <p className="rounded-lg border border-dashed border-line px-3 py-2 text-xs text-slate-500">
        Sign in to add your own syllabus, notes or slides. Answers will then cite them.
      </p>
    );
  }

  const busy = pending.some((p) => !p.error);
  const header = (
    <div className="flex items-center gap-2 text-sm">
      <Paperclip className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="font-medium">Your files</span>
      <span className="text-slate-500">
        {busy ? "Reading…" : selected.length ? `${selected.length} in use` : "none in use"}
      </span>
    </div>
  );

  return (
    <div className="rounded-lg border border-line bg-white">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50"
        >
          {header}
          <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      ) : (
        <div className="px-3 pt-3">{header}</div>
      )}

      {open && (
        <div className="space-y-2 px-3 pt-1 pb-3">
          <p className="text-xs leading-relaxed text-slate-500">
            {purpose} {SUPPORTED_LABEL}, up to {MAX_FILE_LABEL} each. Tick up to {MAX_SELECTED_FILES}.
          </p>
          {files === null ? (
            <p className="text-xs text-slate-500">Loading…</p>
          ) : (
            (files.length > 0 || pending.length > 0) && (
              <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-md border border-line">
                {pending.map((p) => (
                  <li key={p.key} className="flex items-start gap-2 px-2.5 py-1.5 text-sm">
                    {p.error ? (
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-bubblegum" />
                    ) : (
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-slate-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{p.name}</div>
                      <div className={`text-xs ${p.error ? "text-bubblegum" : "text-slate-500"}`}>{p.error ?? "Reading and indexing…"}</div>
                    </div>
                    {p.error && (
                      <button
                        type="button"
                        onClick={() => setPending((ps) => ps.filter((x) => x.key !== p.key))}
                        className="shrink-0 text-xs text-slate-400 hover:text-ink"
                      >
                        Dismiss
                      </button>
                    )}
                  </li>
                ))}
                {files.map((f) => {
                  const on = selected.includes(f.id);
                  return (
                    <li key={f.id} className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && selected.length >= MAX_SELECTED_FILES}
                        onChange={() => toggle(f.id)}
                        aria-label={`Use ${f.title}`}
                        className="h-4 w-4 shrink-0 accent-brand"
                      />
                      <span className="min-w-0 flex-1 truncate" title={f.title}>
                        {f.title}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{formatChars(f.chars)}</span>
                      <button
                        type="button"
                        onClick={() => remove(f)}
                        aria-label={`Delete ${f.title}`}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-bubblegum"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          )}
          <div className="flex items-center justify-between gap-3">
            <label className="btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-sm">
              <Upload className="h-4 w-4" />
              Upload files
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={ACCEPT_ATTR}
                onChange={(e) => e.target.files?.length && upload(e.target.files)}
                className="sr-only"
              />
            </label>
            <Link href="/activity" className="text-xs text-slate-500 hover:text-brand hover:underline">
              Agent activity
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
