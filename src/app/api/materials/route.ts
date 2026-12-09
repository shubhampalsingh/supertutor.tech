import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeUserUsage } from "@/lib/limits";
import { indexMaterial } from "@/lib/agents/retrieval";
import { UploadError, readUpload, validateFile } from "@/lib/agents/extract";
import { Tracer } from "@/lib/agents/trace";
import { limitResponse, requireUserId, unauthorized } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** The learner's own files for Tutor, Solve, Practice and Flashcards (not tied to a plan). */
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const files = await prisma.material.findMany({
    where: { userId, planId: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, kind: true, chars: true, createdAt: true },
    take: 50,
  });
  return Response.json({ files });
}

/** Upload one file to the learner's library: validate, extract text and index it. */
export async function POST(req: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a file to upload." }, { status: 400 });
  try {
    validateFile(file);
  } catch (e) {
    return Response.json({ error: e instanceof UploadError ? e.message : "Couldn't read that file." }, { status: 400 });
  }
  if (!(await consumeUserUsage(userId, "uploads"))) return limitResponse("upload");

  const name = file.name || "Untitled";
  const tracer = Tracer.forUser("upload_file", userId);
  try {
    const doc = await tracer.run(
      "Study Material Retrieval",
      "Validate file and extract text",
      { file: name, mimeType: file.type || "(none)", bytes: file.size },
      () => readUpload(file),
      (d) => ({ accepted: true, kind: d.kind, checks: d.checks, pages: d.pages.length, chars: d.pages.reduce((n, t) => n + t.length, 0), firstPage: d.pages[0]?.slice(0, 400) ?? "" })
    );
    const material = await tracer.run(
      "Study Material Retrieval",
      "Clean, chunk and index for full-text search",
      { pages: doc.pages.length, chunkChars: 1200, overlapChars: 200 },
      () => indexMaterial({ userId, planId: null, title: doc.title, kind: doc.kind, pages: doc.pages }),
      (m) => ({ materialId: m.id, title: m.title, indexedChars: m.chars })
    );
    await tracer.flush();
    return Response.json({ file: material });
  } catch (e) {
    await tracer.flush();
    const msg =
      e instanceof UploadError || (e instanceof Error && e.message.startsWith("No readable"))
        ? e.message
        : "Couldn't read that file. If it's a scanned PDF, try a text-based copy.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
