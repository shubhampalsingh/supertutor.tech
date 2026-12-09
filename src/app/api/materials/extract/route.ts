import { NextRequest } from "next/server";
import { MAX_DOC_CHARS, UploadError, readUpload } from "@/lib/agents/extract";
import { requireUserId, unauthorized } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Read one file for the New plan form. Nothing is stored here: the form keeps
 * the extracted text and sends it with the plan, so each request carries one
 * file and stays under Vercel's 4.5 MB body limit.
 */
export async function POST(req: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a file to upload." }, { status: 400 });
  try {
    const doc = await readUpload(file);
    let left = MAX_DOC_CHARS;
    const pages: string[] = [];
    for (const p of doc.pages) {
      if (left <= 0) break;
      pages.push(p.slice(0, left));
      left -= p.length;
    }
    return Response.json({
      document: { name: file.name, title: doc.title, kind: doc.kind, pages, truncated: left < 0 },
    });
  } catch (e) {
    const msg = e instanceof UploadError ? e.message : "Couldn't read that file.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
