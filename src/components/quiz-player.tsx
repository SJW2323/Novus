"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { QuizQuestion } from "@/lib/quiz";

const LETTERS = ["A", "B", "C", "D"];

export function QuizPlayer({
  quizId,
  questions,
  topicName,
  canMakeAnother,
  notes = {},
}: {
  quizId: string;
  questions: QuizQuestion[];
  topicName: string | null;
  canMakeAnother: boolean;
  notes?: Record<string, string>;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [makingAnother, setMakingAnother] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const question = questions[index];
  const chosen = answers[index];
  const answered = chosen !== null;
  const score = answers.reduce<number>((t, a, i) => t + (a === questions[i].correctIndex ? 1 : 0), 0);

  function choose(option: number) {
    if (answered) return;
    setAnswers((prev) => prev.map((a, i) => (i === index ? option : a)));
  }

  async function next() {
    if (index < questions.length - 1) {
      setIndex((i) => i + 1);
      return;
    }
    setSaving(true);
    // The result is saved (and fed into topic mastery) in the background;
    // the student sees their score straight away either way.
    fetch(`/api/quizzes/${quizId}/attempt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers }),
    })
      .catch(() => {})
      .finally(() => setSaving(false));
    setFinished(true);
  }

  function restart() {
    setAnswers(questions.map(() => null));
    setIndex(0);
    setFinished(false);
  }

  async function makeAnother() {
    if (!topicName) return;
    setMakingAnother(true);
    setError(null);
    const res = await fetch("/api/quizzes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicName }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Couldn't make a new quiz just now.");
      setMakingAnother(false);
      return;
    }
    router.push(`/quizzes/${body.quizId}`);
  }

  if (finished) {
    const wrong = questions.map((q, i) => ({ q, i })).filter(({ q, i }) => answers[i] !== q.correctIndex);
    const ratio = score / questions.length;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-3xl border border-border/70 bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">Your score</p>
          <p className="mt-1 font-heading text-5xl font-semibold">
            {score}
            <span className="text-2xl text-muted-foreground"> / {questions.length}</span>
          </p>
          <p className="mt-3 text-muted-foreground">
            {ratio === 1
              ? "Full marks. That topic is in good shape."
              : ratio >= 0.6
                ? "Solid. Have a look at the ones you missed below."
                : "Worth another go. Go over the explanations below, then try again."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={restart}>
              Try this quiz again
            </Button>
            {canMakeAnother && topicName && (
              <Button onClick={makeAnother} disabled={makingAnother}>
                {makingAnother ? "Writing a new quiz…" : "New quiz on this topic"}
              </Button>
            )}
            <Button variant="ghost" render={<Link href="/quizzes" />}>
              All quizzes
            </Button>
          </div>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          {saving && <p className="mt-3 text-xs text-muted-foreground">Saving your result…</p>}
        </div>

        {(() => {
          const toRead = [...new Set(wrong.map(({ q }) => q.topicName ?? topicName))].filter(
            (t): t is string => Boolean(t && notes[t]),
          );
          if (toRead.length === 0) return null;
          return (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 text-sm">
              <p className="font-medium">Brush up with the notes</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {toRead.map((t) => (
                  <Link
                    key={t}
                    href={`/resources/${notes[t]}`}
                    className="rounded-full border border-primary/40 px-3 py-1 text-primary hover:bg-primary/10"
                  >
                    {t}
                  </Link>
                ))}
              </div>
            </div>
          );
        })()}

        {wrong.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-heading text-lg font-semibold">Go over these</h2>
            {wrong.map(({ q, i }) => (
              <div key={i} className="rounded-2xl border border-border/70 bg-card p-5 text-sm">
                <p className="font-medium">{q.question}</p>
                {answers[i] !== null && (
                  <p className="mt-2 text-destructive">You said: {q.options[answers[i]!]}</p>
                )}
                <p className="mt-1 text-primary">Answer: {q.options[q.correctIndex]}</p>
                <p className="mt-2 text-muted-foreground">{q.explanation}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Question {index + 1} of {questions.length}
        </span>
        <span>{question.topicName ?? topicName}</span>
      </div>
      <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full rounded-full bg-primary"
          animate={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>

      <motion.div
        key={index}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-3xl border border-border/70 bg-card p-6 sm:p-8"
      >
        <h1 className="font-heading text-xl font-semibold leading-snug">{question.question}</h1>

        <div className="mt-6 space-y-3">
          {question.options.map((option, i) => {
            const isCorrect = i === question.correctIndex;
            const isChosen = i === chosen;
            return (
              <button
                key={i}
                type="button"
                onClick={() => choose(i)}
                disabled={answered}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors",
                  !answered && "border-border/80 hover:border-primary/60 hover:bg-primary/5",
                  answered && isCorrect && "border-primary bg-primary/15",
                  answered && isChosen && !isCorrect && "border-destructive bg-destructive/10",
                  answered && !isChosen && !isCorrect && "border-border/50 opacity-60",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    answered && isCorrect
                      ? "border-primary bg-primary text-primary-foreground"
                      : answered && isChosen
                        ? "border-destructive bg-destructive text-white"
                        : "border-border",
                  )}
                >
                  {answered && isCorrect ? (
                    <Check className="size-4" />
                  ) : answered && isChosen ? (
                    <X className="size-4" />
                  ) : (
                    LETTERS[i]
                  )}
                </span>
                <span>{option}</span>
              </button>
            );
          })}
        </div>

        {answered && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6 space-y-4">
            <div
              className={cn(
                "rounded-2xl p-4 text-sm",
                chosen === question.correctIndex ? "bg-primary/10" : "bg-destructive/10",
              )}
            >
              <p className="font-semibold">
                {chosen === question.correctIndex ? "Correct." : "Not quite."}
              </p>
              <p className="mt-1 text-muted-foreground">{question.explanation}</p>
            </div>
            <div className="flex justify-end">
              <Button onClick={next}>{index < questions.length - 1 ? "Next question" : "See my score"}</Button>
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
