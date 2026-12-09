"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Layers, Loader2, RefreshCw, RotateCcw } from "lucide-react";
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

  const studying = studyTitle !== null && cards.length > 0;
  const flipRef = useRef<HTMLButtonElement>(null);

  // Space or Enter turns the card; 1, 2, 3 rate it once it's turned.
  useEffect(() => {
    if (!studying) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (!flipped && (e.key === " " || e.key === "Enter") && t?.tagName !== "BUTTON") {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && ["1", "2", "3"].includes(e.key)) {
        e.preventDefault();
        rate((["again", "good", "easy"] as const)[Number(e.key) - 1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Keep focus on the card as you move through the deck.
  useEffect(() => {
    if (studying) flipRef.current?.focus({ preventScroll: true });
  }, [studying, idx]);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Flashcards"
        description="Make a deck from any topic or your own notes. Each card comes back just before you'd forget it, so a few minutes a day is enough."
      />

      {studying ? (
        <section className="mt-6" aria-label={studyTitle ?? "Study"}>
          <div className="mb-2 flex items-baseline justify-between gap-4 text-sm text-slate-500">
            <span className="min-w-0 truncate font-medium text-slate-600">{studyTitle}</span>
            <span className="shrink-0 tabular-nums">
              Card {idx + 1} of {cards.length}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Deck progress"
            aria-valuemin={0}
            aria-valuemax={cards.length}
            aria-valuenow={idx}
            className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100"
          >
            <div className="bar-fill h-full rounded-full bg-brand" style={{ width: `${(idx / cards.length) * 100}%` }} />
          </div>

          <button
            ref={flipRef}
            key={idx}
            type="button"
            onClick={() => setFlipped(!flipped)}
            aria-label={flipped ? "Answer shown. Turn back to the question" : "Turn the card to see the answer"}
            data-flipped={flipped}
            className="flip block w-full rounded-xl text-left"
          >
            <div className="flip-inner">
              <div className="flip-front card flex min-h-64 flex-col p-6 sm:p-8" aria-hidden={flipped}>
                <span className="label-caps">Question</span>
                <span className="my-auto py-6 text-center text-xl font-medium leading-snug text-balance">{cards[idx].front}</span>
                <span className="text-center text-sm text-slate-500">Tap or press Space to turn over</span>
              </div>
              <div className="flip-back card flex min-h-64 flex-col border-brand/30 p-6 sm:p-8" aria-hidden={!flipped}>
                <span className="label-caps text-brand">Answer</span>
                <span className="my-auto py-6 text-center text-xl font-medium leading-snug text-balance">{cards[idx].back}</span>
                <span className="inline-flex items-center justify-center gap-1 text-sm text-slate-500">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Turn back
                </span>
              </div>
            </div>
          </button>
          <p className="sr-only" aria-live="polite">
            {flipped ? `Answer: ${cards[idx].back}` : ""}
          </p>

          {flipped ? (
            <div role="group" aria-label="How well did you know it?" className="animate-pop mt-4 grid grid-cols-3 gap-2">
              {(
                [
                  ["again", "Again", "in 10 min"],
                  ["good", "Got it", "see it later"],
                  ["easy", "Easy", "much later"],
                ] as const
              ).map(([r, label, hint], n) => (
                <button key={r} onClick={() => rate(r)} className="btn-secondary px-2 py-2.5">
                  {label}
                  <span className="block text-xs font-normal text-slate-500">
                    {hint}
                    <span className="hidden sm:inline"> · {n + 1}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-center text-sm text-slate-600">
              Say the answer in your head first, then turn the card. Trying to recall is what makes it stick.
            </p>
          )}
          <button
            onClick={() => {
              setStudyTitle(null);
              setCards([]);
            }}
            className="mx-auto mt-5 block rounded-md px-3 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-ink"
          >
            Stop for now
          </button>
        </section>
      ) : (
        <>
          {summary && (
            <div className="card animate-pop mt-6 p-6" role="status">
              <div className="flex items-center gap-2 text-sm font-medium text-success">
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
                <RefreshCw className="h-4 w-4" aria-hidden /> Review now
              </button>
            </div>
          )}
          <form onSubmit={generate} className="card mt-6 space-y-5 p-5 sm:p-6">
            <div>
              <label htmlFor="deck-topic" className="mb-1.5 block text-sm font-medium">
                What should the cards cover?
              </label>
              <input
                id="deck-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={materialIds.length ? "Optional with files. For example: week 3 only" : "For example: French irregular verbs, or key terms in week 4"}
                className="input"
              />
            </div>
            <StudyFiles selected={materialIds} onChange={setMaterialIds} purpose="Pick your notes or slides and the cards cover their key ideas, each pointing to its passage." />
            <div role="group" aria-labelledby="deck-count" className="flex items-center gap-2">
              <span id="deck-count" className="mr-1 text-sm font-medium">
                Cards
              </span>
              {[5, 10, 15, 20].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={count === n}
                  onClick={() => setCount(n)}
                  className="choice tabular-nums"
                >
                  {n}
                </button>
              ))}
            </div>
            {error && (
              <div role="alert" className="notice">
                {error}
              </div>
            )}
            <button disabled={busy || !canGenerate} className="btn-primary inline-flex w-full items-center justify-center gap-2 py-2.5">
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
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
                    <Layers className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{d.title}</div>
                      <div className="text-sm text-slate-500">{d.cardCount} cards</div>
                    </div>
                    {d.dueCount > 0 && (
                      <span className="ml-auto shrink-0 rounded-md bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning">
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
