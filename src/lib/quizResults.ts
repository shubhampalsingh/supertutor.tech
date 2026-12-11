import type { TopicQuestion } from "@/lib/agents/assessment";

export type StoredSource = { title: string; page: number | null; snippet: string };
/** Plan topic quizzes store `{ items, sources }`; practice quizzes store a bare question array. */
export type StoredTopicQuiz = { items: TopicQuestion[]; sources: Record<string, StoredSource> };
type PracticeQuestion = { question: string; options: string[]; answerIndex: number; explanation: string };

export type ReviewedQuestion = {
  question: string;
  options: string[];
  correct: boolean;
  picked: number;
  answerIndex: number;
  explanation: string;
  concept: string;
  source: ({ ref: string } & StoredSource) | null;
};

function numbers(v: unknown): number[] {
  return Array.isArray(v) ? v.map((x) => (typeof x === "number" ? x : -1)) : [];
}

/** Pair each stored question with the learner's saved answer. Works for both quiz shapes. */
export function reviewQuestions(stored: unknown, answers: unknown): ReviewedQuestion[] {
  const picked = numbers(answers);
  const topic = stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as StoredTopicQuiz) : null;
  const items: (TopicQuestion | PracticeQuestion)[] = topic ? topic.items ?? [] : Array.isArray(stored) ? (stored as PracticeQuestion[]) : [];
  return items.map((q, i) => {
    const p = picked[i] ?? -1;
    const ref = "sourceRef" in q ? q.sourceRef : "";
    const src = ref && topic?.sources?.[ref];
    return {
      question: q.question,
      options: q.options,
      correct: p === q.answerIndex,
      picked: p,
      answerIndex: q.answerIndex,
      explanation: q.explanation,
      concept: "concept" in q ? q.concept : "",
      source: src ? { ref, ...src } : null,
    };
  });
}
