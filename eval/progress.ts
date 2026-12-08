/**
 * Progress and Revision agent + Orchestrator evaluation (simulation).
 * Simulated learners have a hidden true ability p (chance of answering a
 * question correctly). A learner has truly mastered the topic when p >= 0.75.
 * Each learner takes 5-question quizzes; after every quiz the app's own
 * updateMastery() rule updates the estimate and the pass rule decides
 * "mastered" (advance) or "revise" (reteach). We compare that decision with
 * the truth: positive class = mastered.
 */
import { updateMastery } from "@/lib/agents/progress";
import { rng } from "./dataset";

export const TRUE_MASTERY = 0.75;
const QUESTIONS = 5;
const ATTEMPTS = 4;

type Learner = { p: number; accuracies: number[] };

export function simulateLearners(n: number, seed: number): Learner[] {
  const rand = rng(seed);
  return Array.from({ length: n }, () => {
    const p = 0.2 + rand() * 0.8; // ability between 0.2 and 1.0
    const accuracies = Array.from({ length: ATTEMPTS }, () => {
      let right = 0;
      for (let q = 0; q < QUESTIONS; q++) if (rand() < p) right++;
      return right / QUESTIONS;
    });
    return { p, accuracies };
  });
}

export type Confusion = { tp: number; fp: number; tn: number; fn: number };
export type Metrics = Confusion & { accuracy: number; precision: number; recall: number; f1: number };

function metrics(c: Confusion): Metrics {
  const precision = c.tp + c.fp ? c.tp / (c.tp + c.fp) : 0;
  const recall = c.tp + c.fn ? c.tp / (c.tp + c.fn) : 0;
  return {
    ...c,
    accuracy: (c.tp + c.tn) / (c.tp + c.tn + c.fp + c.fn),
    precision,
    recall,
    f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
  };
}

/** Decision after each attempt, using the app's mastery update and a given threshold. */
export function evaluateDecisions(learners: Learner[], threshold: number): Metrics[] {
  const perAttempt: Confusion[] = Array.from({ length: ATTEMPTS }, () => ({ tp: 0, fp: 0, tn: 0, fn: 0 }));
  for (const l of learners) {
    let mastery = 0;
    l.accuracies.forEach((acc, attempt) => {
      mastery = updateMastery(mastery, attempt, acc);
      const predicted = mastery >= threshold && acc >= 0.6;
      const truth = l.p >= TRUE_MASTERY;
      const c = perAttempt[attempt];
      if (predicted && truth) c.tp++;
      else if (predicted && !truth) c.fp++;
      else if (!predicted && truth) c.fn++;
      else c.tn++;
    });
  }
  return perAttempt.map(metrics);
}

export const THRESHOLDS = [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];
