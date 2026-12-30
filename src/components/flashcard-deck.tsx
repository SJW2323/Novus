"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_BOX } from "@/lib/quiz";

export interface FlashcardData {
  id: string;
  front: string;
  back: string;
  topicName: string | null;
  box: number;
  // Worked out on the server when the page loads, so every render agrees.
  isDue: boolean;
}

type Mode = "review" | "browse";

// Two ways to use the deck: "Due today" is spaced repetition - only the
// cards that are due, and the student marks each one, so cards they know
// come back less often and cards they don't come back sooner. "All cards"
// is a plain flip-through of everything, optionally by topic.
export function FlashcardDeck({ cards }: { cards: FlashcardData[] }) {
  const due = useMemo(() => cards.filter((c) => c.isDue), [cards]);
  const [mode, setMode] = useState<Mode>(due.length > 0 ? "review" : "browse");

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-6 flex justify-center gap-2">
        <ModeButton active={mode === "review"} onClick={() => setMode("review")}>
          Due today{due.length > 0 ? ` (${due.length})` : ""}
        </ModeButton>
        <ModeButton active={mode === "browse"} onClick={() => setMode("browse")}>
          All cards ({cards.length})
        </ModeButton>
      </div>
      {mode === "review" ? <ReviewDeck cards={due} /> : <BrowseDeck cards={cards} />}
    </div>
  );
}

function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full px-4 py-1.5 text-sm transition-colors",
        active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function CardFace({ card, flipped, onFlip }: { card: FlashcardData; flipped: boolean; onFlip: () => void }) {
  return (
    <>
      <motion.button
        key={`${card.id}-${flipped}`}
        type="button"
        onClick={onFlip}
        initial={{ rotateX: 70, opacity: 0.4 }}
        animate={{ rotateX: 0, opacity: 1 }}
        transition={{ duration: 0.25 }}
        className="glow-card flex min-h-56 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border/70 bg-card p-8 text-center"
      >
        <span className="text-xs uppercase tracking-wide text-muted-foreground">
          {flipped ? "Answer" : "Question"}
        </span>
        <span className="text-lg font-medium">{flipped ? card.back : card.front}</span>
      </motion.button>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        {flipped ? "Tap to see the question" : "Tap to reveal the answer"}
      </p>
    </>
  );
}

function ReviewDeck({ cards }: { cards: FlashcardData[] }) {
  // Cards the student didn't know go to the back of the queue and come round
  // again before the session ends.
  const [queue, setQueue] = useState(cards);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);
  const [knew, setKnew] = useState(0);

  const card = queue[0];

  function mark(knewIt: boolean) {
    if (!card) return;
    fetch("/api/flashcards/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: card.id, knewIt }),
    }).catch(() => {});

    setFlipped(false);
    if (knewIt) {
      setDone((d) => d + 1);
      setKnew((k) => k + 1);
      setQueue((q) => q.slice(1));
    } else {
      setQueue((q) => [...q.slice(1), { ...q[0], box: 0 }]);
    }
  }

  if (cards.length === 0) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card p-8 text-center">
        <p className="font-heading text-lg font-semibold">Nothing due right now</p>
        <p className="mt-2 text-sm text-muted-foreground">
          You&apos;re up to date. Cards come back when you&apos;re about to forget them, so check in tomorrow, or browse all your cards.
        </p>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card p-8 text-center">
        <p className="font-heading text-xl font-semibold">All done for today</p>
        <p className="mt-2 text-sm text-muted-foreground">
          You reviewed {done} card{done === 1 ? "" : "s"}. The ones you know will come back in a few days; anything you found hard comes back sooner.
        </p>
      </div>
    );
  }

  const strength = Math.round((card.box / MAX_BOX) * 100);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground">
        <span>{queue.length} left{card.topicName ? ` · ${card.topicName}` : ""}</span>
        <span>{knew} known</span>
      </div>
      <CardFace card={card} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
      <div className="mt-2 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <span>Memory strength</span>
        <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(6, strength)}%` }} />
        </span>
      </div>

      <div className="mt-6 flex items-center justify-center gap-3">
        {flipped ? (
          <>
            <Button variant="outline" onClick={() => mark(false)}>
              Still learning
            </Button>
            <Button onClick={() => mark(true)}>Got it</Button>
          </>
        ) : (
          <Button onClick={() => setFlipped(true)}>Show answer</Button>
        )}
      </div>
    </div>
  );
}

function BrowseDeck({ cards }: { cards: FlashcardData[] }) {
  const topics = useMemo(
    () => Array.from(new Set(cards.map((c) => c.topicName).filter((t): t is string => !!t))).sort(),
    [cards],
  );
  const [topic, setTopic] = useState<string>("all");
  const visible = topic === "all" ? cards : cards.filter((c) => c.topicName === topic);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = visible[Math.min(index, visible.length - 1)];

  function go(delta: number) {
    setFlipped(false);
    setIndex((i) => Math.max(0, Math.min(visible.length - 1, i + delta)));
  }

  return (
    <div>
      {topics.length > 1 && (
        <div className="mb-4 flex justify-center">
          <label className="sr-only" htmlFor="flashcard-topic">
            Topic
          </label>
          <select
            id="flashcard-topic"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setIndex(0);
              setFlipped(false);
            }}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
          >
            <option value="all">All topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      )}

      {card && (
        <>
          <p className="mb-3 text-center text-sm text-muted-foreground">
            Card {Math.min(index, visible.length - 1) + 1} of {visible.length}
            {card.topicName ? ` · ${card.topicName}` : ""}
          </p>
          <CardFace card={card} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
          <div className="mt-6 flex items-center justify-center gap-4">
            <Button variant="outline" onClick={() => go(-1)} disabled={index === 0}>
              Previous
            </Button>
            <Button onClick={() => go(1)} disabled={index >= visible.length - 1}>
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
