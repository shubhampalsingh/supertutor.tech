/**
 * File reading for the Study Material Retrieval agent.
 * Validates an uploaded file (size, type, real signature) and pulls its text
 * out page by page. Used by both material upload and the New plan form.
 */
import { strFromU8, unzipSync } from "fflate";
import { extractPdfPages } from "./retrieval";
import { MAX_FILE_BYTES, MAX_FILE_LABEL, SUPPORTED_LABEL, detectKind, type FileKind } from "@/lib/uploads";

export type { FileKind } from "@/lib/uploads";
export { MAX_DOC_CHARS, MAX_PLAN_DOCS } from "@/lib/uploads";

export type ReadFile = { title: string; kind: FileKind; pages: string[]; checks: string[] };

export class UploadError extends Error {}

export function titleFromName(name: string): string {
  return (name.replace(/\.(pdf|docx|txt|md|markdown)$/i, "").trim() || "Untitled").slice(0, 200);
}

/** Validate a file's size and type. Throws UploadError with a learner-facing message. */
export function validateFile(file: File): { name: string; kind: FileKind } {
  const name = file.name || "Untitled";
  if (file.size === 0) throw new UploadError(`“${name}” is empty.`);
  if (file.size > MAX_FILE_BYTES) {
    throw new UploadError(`“${name}” is too large. Files must be under ${MAX_FILE_LABEL}.`);
  }
  if (/\.doc$/i.test(name) || file.type === "application/msword") {
    throw new UploadError("Older .doc files aren't supported. Save it as .docx or PDF and try again.");
  }
  const kind = detectKind(name, file.type);
  if (!kind) throw new UploadError(`“${name}” isn't a supported type. Use ${SUPPORTED_LABEL}.`);
  return { name, kind };
}

/** Validate, then extract text. Throws UploadError for anything the learner can fix. */
export async function readUpload(file: File): Promise<ReadFile> {
  const { name, kind } = validateFile(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checks = [`size 1 B to ${MAX_FILE_LABEL}`, "allowed type or extension"];

  // Check the real file signature, not just the extension.
  if (kind === "pdf") {
    if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
      throw new UploadError(`“${name}” doesn't look like a valid PDF.`);
    }
    checks.push("%PDF signature");
  }
  if (kind === "docx") {
    if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) {
      throw new UploadError(`“${name}” doesn't look like a valid Word document.`);
    }
    checks.push("ZIP signature");
  }

  let pages: string[];
  try {
    if (kind === "pdf") pages = await extractPdfPages(bytes);
    else if (kind === "docx") pages = [extractDocxText(bytes)];
    else pages = [new TextDecoder().decode(bytes)];
  } catch {
    throw new UploadError(
      kind === "pdf"
        ? `Couldn't read “${name}”. If it's a scanned PDF, try a text-based copy.`
        : `Couldn't read “${name}”.`
    );
  }
  if (!pages.some((p) => p.trim().length > 0)) {
    throw new UploadError(`No readable text found in “${name}”.`);
  }
  return { title: titleFromName(name), kind, pages, checks };
}

// ---- Word (.docx) ----

const MAX_DOCX_XML_BYTES = 40 * 1024 * 1024; // guard against zip bombs

/**
 * A .docx is a ZIP; the body text lives in word/document.xml. Paragraphs map to
 * lines, table cells to tab-separated text. Headers, footers and comments are
 * left out on purpose.
 */
export function extractDocxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, {
    filter: (f) => f.name === "word/document.xml" && f.originalSize <= MAX_DOCX_XML_BYTES,
  });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("word/document.xml missing");
  return docxXmlToText(strFromU8(xml));
}

export function docxXmlToText(xml: string): string {
  const body = xml.replace(/<w:(?:instrText|delText)[^>]*>[\s\S]*?<\/w:(?:instrText|delText)>/g, "");
  const out = body
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:(?:br|cr)\b[^>]*\/>/g, "\n")
    .replace(/<\/w:p>\s*<\/w:tc>/g, "</w:tc>") // last paragraph of a cell ends the cell, not the line
    .replace(/<\/w:tc>/g, "\t")
    .replace(/<\/w:tr>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_m, e: string) => {
      const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
      if (named[e.toLowerCase()]) return named[e.toLowerCase()];
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
  return out
    .split("\n")
    .map((l) => l.replace(/\t+$/, "").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
