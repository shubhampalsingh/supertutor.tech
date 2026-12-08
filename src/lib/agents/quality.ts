/**
 * Quality and Safety agent: checks an answer after it is written.
 * The grounding rules in teaching.ts tell the model how to cite; this check
 * verifies the result in code: which citations point at real retrieved
 * passages, which do not, and whether unsupported parts were flagged.
 */
import type { Passage } from "./retrieval";

export type GroundingReport = {
  passagesAvailable: number;
  citationsUsed: string[];
  invalidCitations: string[];
  uncitedPassages: string[];
  generalKnowledgeFlags: number;
  grounded: boolean;
  verdict: string;
};

export function checkGrounding(text: string, passages: Passage[]): GroundingReport {
  const valid = new Set(passages.map((p) => p.ref));
  const cited = [...new Set([...text.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]))];
  const invalid = cited.filter((c) => !valid.has(c));
  const used = cited.filter((c) => valid.has(c));
  const flags = (text.match(/general knowledge, not from your materials/gi) ?? []).length;
  const grounded = invalid.length === 0 && (passages.length === 0 ? true : used.length > 0 || flags > 0);
  let verdict: string;
  if (invalid.length) verdict = `Cites passages that were not retrieved: ${invalid.join(", ")}.`;
  else if (passages.length === 0) verdict = flags ? "No materials matched; answer is flagged as general knowledge." : "No materials matched; answer is general knowledge and not flagged.";
  else if (used.length === 0 && flags === 0) verdict = "Materials were available but the answer cites none and flags nothing.";
  else verdict = `All ${used.length} citation(s) point at retrieved passages.`;
  return {
    passagesAvailable: passages.length,
    citationsUsed: used,
    invalidCitations: invalid,
    uncitedPassages: passages.map((p) => p.ref).filter((r) => !used.includes(r)),
    generalKnowledgeFlags: flags,
    grounded,
    verdict,
  };
}
