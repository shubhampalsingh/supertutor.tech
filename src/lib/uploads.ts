/** Upload limits and file types, shared by the browser and the server. */

export type FileKind = "pdf" | "docx" | "text";

/**
 * Vercel rejects function request bodies over 4.5 MB, so one file has to stay
 * under that with room for the multipart envelope.
 */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_FILE_LABEL = "4 MB";
export const ACCEPT_ATTR =
  ".pdf,.txt,.md,.markdown,.docx,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const SUPPORTED_LABEL = "PDF, Word (.docx), TXT or MD";

/** New plan form: most text kept per file, and most files per plan. */
export const MAX_DOC_CHARS = 150_000;
export const MAX_PLAN_DOCS = 5;

/** Tutor, Solve, Practice and Flashcards: most of the learner's files used at once. */
export const MAX_SELECTED_FILES = 5;

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function detectKind(name: string, mime: string): FileKind | null {
  if (mime === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (mime === DOCX_MIME || /\.docx$/i.test(name)) return "docx";
  if (["text/plain", "text/markdown"].includes(mime) || /\.(txt|md|markdown)$/i.test(name)) return "text";
  return null;
}
