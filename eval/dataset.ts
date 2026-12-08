/**
 * SciQ dataset loader (Welbl, Liu and Gardner, 2017): 13,679 crowdsourced
 * science exam questions, each with four options and, for most, a supporting
 * paragraph. Licence: CC BY-NC 3.0. Downloaded on first run, not committed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";

export type SciQItem = {
  question: string;
  correct_answer: string;
  distractor1: string;
  distractor2: string;
  distractor3: string;
  support: string;
};
export type Split = "train" | "valid" | "test";

const URL = "https://ai2-public-datasets.s3.amazonaws.com/sciq/SciQ.zip";
const DIR = join(__dirname, "data");

export async function loadSciQ(): Promise<Record<Split, SciQItem[]>> {
  const cached = join(DIR, "sciq.json");
  if (existsSync(cached)) return JSON.parse(readFileSync(cached, "utf8"));
  mkdirSync(DIR, { recursive: true });
  console.log(`Downloading SciQ from ${URL} …`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`SciQ download failed: HTTP ${res.status}`);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const pick = (split: Split): SciQItem[] => {
    const name = Object.keys(files).find((f) => !f.includes("__MACOSX") && f.endsWith(`/${split}.json`));
    if (!name) throw new Error(`SciQ archive has no ${split}.json`);
    return JSON.parse(strFromU8(files[name]));
  };
  const data = { train: pick("train"), valid: pick("valid"), test: pick("test") };
  writeFileSync(cached, JSON.stringify(data));
  return data;
}

/** Deterministic PRNG (mulberry32) so every run gives the same numbers. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
