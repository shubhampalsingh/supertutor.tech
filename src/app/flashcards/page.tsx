"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Layers, RefreshCw } from "lucide-react";
import { RewardNote } from "@/components/Reward";
import type { Reward } from "@/lib/habits";
import { PageHeader } from "@/components/PageHeader";
import { StudyFiles } from "@/components/StudyFiles";

type CardT = { id?: string; front: string; back: string };
type DeckSummary = {
  id: string;
  title: string;
  topic: string;
  cardCount: number;
  dueCount: number;
};

type Summary = { title: string; again: number; good: number; easy: number; reward: Reward | null };

export default function FlashcardsPage() {
  return (
    <Suspense fallback={null}>
      <Flashcards />
    </Suspense>
  );
}

function Flashcards() {
  const params = useSearchParams();
  const router = useRouter();
  const autoStarted = useRef(false);
  const [topic, setTopic] = useState("");
  const [materialIds, setMaterialIds] = useState<string[]>([]);
  const canGenerate = topic.trim().length >= 2 || materialIds.length > 0;
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decks, setDecks] = useState<DeckSummary[]>([]);

  // Study state
  const [studyTitle, setStudyTitle] = useState<string | null>(null);
  const [cards, setCards] = useState<CardT[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [tally, setTally] = useState({ again: 0, good: 0, easy: 0 });
  const [lastReward, setLastReward] = useState<Reward | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const totalDue = decks.reduce((n, d) => n + d.dueCount, 0);

  useEffect(() => {
    fetch("/api/decks")
      .then((r) => r.json())
      .then((d) => setDecks(d.decks ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (autoStarted.current || params.get("review") !== "due") return;
    autoStarted.current = true;
    fetch("/api/review")
      .then((r) => r.json())
      .then((d) => {
        if (!d.cards?.length) return;
        setStudyTitle("Today's review");
        setCards(d.cards);
      })
      .catch(() => {});
  }, [params]);

  async function reviewDue() {
    const data = await fetch("/api/review").then((r) => r.json()).catch(() => ({ cards: [] }));
    if (data.cards?.length) startStudy("Today's review", data.cards);
  }

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (!canGenerate || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim(), materialIds, count }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "We couldn't make that deck. Try again, or narrow the topic.");
        return;
      }
      if (data.deckId) {
        const full = await fetch(`/api/decks/${data.deckId}`).then((r) => r.json());
        startStudy(data.title, full.deck?.cards ?? data.cards);
        setDecks((d) => [
          {
            id: data.deckId,
            title: data.title,
            topic: topic.trim() || "From your files",
            cardCount: data.cards.length,
            dueCount: data.cards.length,
          },
          ...d,
        ]);
      } else {
        startStudy(data.title, data.cards);
      }
      setTopic("");
    } catch {
      setError("Connection dropped. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  function startStudy(title: string, deckCards: CardT[]) {
    setStudyTitle(title);
    setCards(deckCards);
    setIdx(0);
    setFlipped(false);
    setTally({ again: 0, good: 0, easy: 0 });
    setLastReward(null);
    setSummary(null);
  }

  async function openDeck(id: string) {
    const data = await fetch(`/api/decks/${id}`).then((r) => r.json());
    if (data.deck) startStudy(data.deck.title, data.deck.cards);
  }

  async function rate(rating: "again" | "good" | "easy") {
    const card = cards[idx];
    const nextTally = { ...tally, [rating]: tally[rating] + 1 };
    setTally(nextTally);
    const last = idx + 1 >= cards.length;
    let reward = lastReward;
    if (card.id) {
      const req = fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: card.id, rating }),
      })
        .then((r) => r.json())
        .then((d) => (d.reward as Reward | undefined) ?? null)
        .catch(() => null);
      if (last) {
        reward = (await req) ?? reward;
      } else {
        req.then((r) => r && setLastReward(r));
      }
    }
    if (!last) {
      setIdx(idx + 1);
      setFlipped(false);
    } else {
      // Sum the XP of the whole session for the summary.
      const xp = nextTally.again * 1 + (nextTally.good + nextTally.easy) * 3;
      setSummary({ title: studyTitle ?? "Deck", ...nextTally, reward: reward ? { ...reward, xp } : null });
      setStudyTitle(null);
      setCards([]);
      router.refresh(); // update the streak in the header
      setDecks((ds) => ds.map((d) => ({ ...d, dueCount: 0 })));
      fetch("/api/decks")
        .then((r) => r.json())
        .then((d) => setDecks(d.decks ?? []))
        .catch(() => {});
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        eyebrow="Flashcards"
        title="Flashcards"
        description="Make a deck from any topic or your own notes. Each card comes back just before you'd forget it, so a few minutes a day is enough."
      />

      {studyTitle && cards.length > 0 ? (
        <div className="animate-pop mt-6">
          <div className="mb-2 flex items-center justify-between text-sm font-bold text-slate-500">
            <span>{studyTitle}</span>
            <span>
              {idx + 1} / {cards.length}
            </span>
          </div>
          <button
            onClick={() => setFlipped(!flipped)}
            className="card flex min-h-64 w-full items-center justify-center p-8 text-center transition hover:border-slate-300"
          >
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                {flipped ? "Answer" : "Question · tap to reveal"}
              </div>
              <div className="text-xl font-medium">
                {flipped ? cards[idx].back : cards[idx].front}
              </div>
            </div>
          </button>
          {flipped ? (
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button
                onClick={() => rate("again")}
                className="btn-secondary py-2.5"
              >
                Again
                <span className="block text-xs font-normal text-slate-500">in 10 min</span>
              </button>
              <button
                onClick={() => rate("good")}
                className="btn-secondary py-2.5"
              >
                Got it
                <span className="block text-xs font-normal text-slate-500">see it later</span>
              </button>
              <button
                onClick={() => rate("easy")}
                className="btn-secondary py-2.5"
              >
                Easy
                <span className="block text-xs font-normal text-slate-500">much later</span>
              </button>
            </div>
          ) : (
            <p className="mt-4 text-center text-sm text-slate-500">
              Say the answer in your head first, then tap the card. Trying to recall is what makes it stick.
            </p>
          )}
          <button
            onClick={() => {
              setStudyTitle(null);
              setCards([]);
            }}
            className="mx-auto mt-4 block text-sm font-bold text-slate-400 hover:text-slate-600"
          >
            Stop for now
          </button>
        </div>
      ) : (
        <>
          {summary && (
            <div className="card animate-pop mt-6 p-6">
              <div className="flex items-center gap-2 text-sm font-medium text-mint">
                <Check className="h-4 w-4" aria-hidden /> Session complete
              </div>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">{summary.title}</h2>
              <p className="mt-1 text-slate-600">
                {summary.good + summary.easy} recalled
                {summary.again > 0 ? `, ${summary.again} to see again soon` : ", none missed"}. Each card is now scheduled for
                the moment it&apos;s most useful to review.
              </p>
              <div className="mt-4">
                <RewardNote reward={summary.reward} />
              </div>
            </div>
          )}
          {!summary && totalDue > 0 && (
            <div className="card mt-6 flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
              <div>
                <div className="font-medium">
                  {totalDue} card{totalDue === 1 ? "" : "s"} due today
                </div>
                <div className="text-sm text-slate-500">About {Math.max(2, Math.ceil(totalDue * 0.4))} minutes across all your decks.</div>
              </div>
              <button onClick={reviewDue} className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm">
                <RefreshCw className="h-4 w-4" /> Review now
              </button>
            </div>
          )}
          <form onSubmit={generate} className="card animate-pop mt-6 space-y-5 p-6">
            <div>
              <label className="mb-1.5 block text-sm font-medium">What should the cards cover?</label>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={materialIds.length ? "Optional with files. For example: week 3 only" : "For example: French irregular verbs, or key terms in week 4"}
                className="input"
              />
            </div>
            <StudyFiles selected={materialIds} onChange={setMaterialIds} purpose="Pick your notes or slides and the cards cover their key ideas, each pointing to its passage." />
            <div className="flex items-center gap-2">
              <label className="mr-1 text-sm font-medium">Cards</label>
              {[5, 10, 15, 20].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setCount(n)}
                  className={`rounded-md border px-3.5 py-1.5 text-sm font-medium ${
                    count === n
                      ? "border-brand bg-brand text-white"
                      : "border-line bg-white text-slate-600"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            {error && (
              <div className="rounded-lg border border-sunny/30 bg-sunny/5 px-4 py-2 text-sm">
                {error}
              </div>
            )}
            <button disabled={busy || !canGenerate} className="btn-primary w-full py-2.5">
              {busy ? "Making your cards…" : "Make deck"}
            </button>
          </form>

          {decks.length > 0 && (
            <div className="mt-8">
              <h2 className="mb-3 font-semibold">Your decks</h2>
              <p className="-mt-2 mb-3 text-sm text-slate-500">Open a deck to study every card in it.</p>
              <div className="space-y-2">
                {decks.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => openDeck(d.id)}
                    className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-slate-300"
                  >
                    <Layers className="h-5 w-5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{d.title}</div>
                      <div className="text-sm text-slate-500">{d.cardCount} cards</div>
                    </div>
                    {d.dueCount > 0 && (
                      <span className="ml-auto rounded-md bg-sunny/10 px-2 py-0.5 text-xs font-medium text-sunny">
                        {d.dueCount} due today
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
