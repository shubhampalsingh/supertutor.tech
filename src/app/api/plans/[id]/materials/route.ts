import { NextRequest } from "next/server";
import { consumeUserUsage } from "@/lib/limits";
import { indexMaterial } from "@/lib/agents/retrieval";
import { UploadError, readUpload, validateFile } from "@/lib/agents/extract";
import { Tracer } from "@/lib/agents/trace";
import { getOwnedPlan, limitResponse, notFound, requireUserId, unauthorized } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Upload a PDF / Word / text / Markdown file, validate it, and index it for retrieval. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const plan = await getOwnedPlan(userId, id);
  if (!plan) return notFound();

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
  const tracer = new Tracer("upload_material", id);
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
      () => indexMaterial({ userId, planId: id, title: doc.title, kind: doc.kind, pages: doc.pages }),
      (m) => ({ materialId: m.id, title: m.title, indexedChars: m.chars })
    );
    await tracer.flush();
    return Response.json({ material });
  } catch (e) {
    await tracer.flush();
    const msg =
      e instanceof UploadError || (e instanceof Error && e.message.startsWith("No readable"))
        ? e.message
        : "Couldn't read that file. If it's a scanned PDF, try a text-based copy.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
