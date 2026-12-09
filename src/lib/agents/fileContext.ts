/**
 * Study Material Retrieval for the standalone tools (Tutor, Solve, Practice,
 * Flashcards). The learner picks some of their own files; this loads the parts
 * the agent should read, with [S1]-style references for citations.
 *
 * Small selections are passed whole. Larger ones get the passages that best
 * match the query (Postgres full-text search), topped up with passages spread
 * evenly through each file so a quiz or deck covers the whole document.
 */
import { prisma } from "@/lib/prisma";
import type { Passage } from "./retrieval";
import { MAX_SELECTED_FILES } from "@/lib/uploads";

export { MAX_SELECTED_FILES };

export type FileContext = {
  files: { id: string; title: string; chars: number }[];
  passages: Passage[];
  mode: "whole files" | "search and spread" | "none";
  chars: number;
};

type Chunk = { materialId: string; idx: number; page: number | null; content: string };

export async function loadFileContext(opts: {
  userId: string;
  materialIds: string[];
  query?: string;
  budget: number;
}): Promise<FileContext> {
  const ids = [...new Set(opts.materialIds)].slice(0, MAX_SELECTED_FILES);
  if (ids.length === 0) return { files: [], passages: [], mode: "none", chars: 0 };
  // Ownership check: only the learner's own files.
  const files = await prisma.material.findMany({
    where: { id: { in: ids }, userId: opts.userId },
    select: { id: true, title: true, chars: true },
  });
  if (files.length === 0) return { files: [], passages: [], mode: "none", chars: 0 };
  const owned = files.map((f) => f.id);
  const total = files.reduce((n, f) => n + f.chars, 0);
  const title = new Map(files.map((f) => [f.id, f.title]));

  let picked: Chunk[];
  let mode: FileContext["mode"];
  if (total <= opts.budget) {
    mode = "whole files";
    picked = await prisma.materialChunk.findMany({
      where: { materialId: { in: owned } },
      orderBy: [{ materialId: "asc" }, { idx: "asc" }],
      select: { materialId: true, idx: true, page: true, content: true },
    });
  } else {
    mode = "search and spread";
    const matched = opts.query?.trim() ? await searchChunks(owned, opts.query, 12) : [];
    picked = [];
    let used = 0;
    const seen = new Set<string>();
    const take = (c: Chunk) => {
      const key = `${c.materialId}:${c.idx}`;
      if (seen.has(key) || used + c.content.length > opts.budget) return;
      seen.add(key);
      picked.push(c);
      used += c.content.length;
    };
    // Best matches first (up to about 60% of the budget), then an even spread.
    for (const c of matched) if (used < opts.budget * 0.6) take(c);
    const all = await prisma.materialChunk.findMany({
      where: { materialId: { in: owned } },
      orderBy: [{ materialId: "asc" }, { idx: "asc" }],
      select: { materialId: true, idx: true, page: true, content: true },
    });
    const perFile = new Map<string, Chunk[]>();
    for (const c of all) perFile.set(c.materialId, [...(perFile.get(c.materialId) ?? []), c]);
    const left = opts.budget - used;
    const avg = all.length ? all.reduce((n, c) => n + c.content.length, 0) / all.length : 1;
    const slots = Math.max(1, Math.floor(left / avg / Math.max(1, perFile.size)));
    for (const chunks of perFile.values()) {
      const step = Math.max(1, chunks.length / slots);
      for (let i = 0; i < chunks.length && i / step < slots; i += step) take(chunks[Math.floor(i)]);
    }
    // Read in document order so the agent sees the material as written.
    picked.sort((a, b) => (a.materialId === b.materialId ? a.idx - b.idx : owned.indexOf(a.materialId) - owned.indexOf(b.materialId)));
  }

  const passages = picked.map((c, i) => ({
    ref: `S${i + 1}`,
    materialId: c.materialId,
    title: title.get(c.materialId) ?? "File",
    page: c.page,
    content: c.content,
  }));
  return { files, passages, mode, chars: passages.reduce((n, p) => n + p.content.length, 0) };
}

async function searchChunks(materialIds: string[], query: string, limit: number): Promise<Chunk[]> {
  const terms = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 24)
    .join(" OR ");
  if (!terms) return [];
  return prisma.$queryRaw<Chunk[]>`
    SELECT c."materialId", c.idx, c.page, c.content
    FROM "MaterialChunk" c
    WHERE c."materialId" = ANY(${materialIds})
      AND to_tsvector('english', c.content) @@ websearch_to_tsquery('english', ${terms})
    ORDER BY ts_rank(to_tsvector('english', c.content), websearch_to_tsquery('english', ${terms})) DESC
    LIMIT ${limit}`;
}

/** Short summary of what was loaded, for the agent trace. */
export function describeContext(ctx: FileContext) {
  return {
    mode: ctx.mode,
    files: ctx.files.map((f) => ({ title: f.title, chars: f.chars })),
    passages: ctx.passages.length,
    charsSent: ctx.chars,
    refs: ctx.passages.slice(0, 15).map((p) => `${p.ref} ${p.title}${p.page ? ` p.${p.page}` : ""}: ${p.content.slice(0, 120)}`),
  };
}

/** Turn (S2)-style references into the file name and page the learner can check. */
export function resolveRefs(text: string, passages: Passage[]): string {
  const byRef = new Map(passages.map((p) => [p.ref, p]));
  return text.replace(/\(?\[?\b(S\d+)\b\]?\)?/g, (m, ref: string) => {
    const p = byRef.get(ref);
    return p ? `(${p.title}${p.page ? `, p. ${p.page}` : ""})` : m;
  });
}
