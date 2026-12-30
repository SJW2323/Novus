"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TopicQuizPicker({
  topics,
  suggested,
}: {
  topics: string[];
  suggested: string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(suggested[0] ?? topics[0] ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(topicName: string) {
    setSelected(topicName);
    setLoading(true);
    setError(null);
    const res = await fetch("/api/quizzes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicName }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Couldn't make a quiz just now.");
      setLoading(false);
      return;
    }
    router.push(`/quizzes/${body.quizId}`);
  }

  return (
    <div className="space-y-4">
      {suggested.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-muted-foreground">Suggested for you, from topics you&apos;ve found hard:</p>
          <div className="flex flex-wrap gap-2">
            {suggested.map((t) => (
              <button
                key={t}
                type="button"
                disabled={loading}
                onClick={() => start(t)}
                className={cn(
                  "rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm text-primary transition-colors hover:bg-primary/20 disabled:opacity-60",
                  loading && selected === t && "animate-pulse",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="quiz-topic">
          Topic
        </label>
        <select
          id="quiz-topic"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={loading}
          className="h-10 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
        >
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <Button onClick={() => start(selected)} disabled={loading || !selected}>
          {loading ? "Writing your quiz…" : "Start a 5-question quiz"}
        </Button>
      </div>
      {loading && <p className="text-xs text-muted-foreground">This takes about 10–20 seconds.</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
