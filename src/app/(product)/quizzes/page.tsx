import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { hasActivePlan } from "@/lib/stripe";
import { extractTopicName } from "@/lib/utils";
import { TopicQuizPicker } from "@/components/topic-quiz-picker";

export default async function QuizzesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: subscription }, { data: profile }] = await Promise.all([
    supabase.from("subscriptions").select("tier, status").eq("student_id", user.id).maybeSingle(),
    supabase.from("profiles").select("exam_board").eq("id", user.id).maybeSingle(),
  ]);

  if (!hasActivePlan(subscription)) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <h1 className="font-heading text-3xl font-semibold">Quick quizzes</h1>
        <p className="mt-3 text-muted-foreground">
          Five-question quizzes after every call with Novus, and on any topic
          you choose. Included in every plan.
        </p>
        <Button className="mt-6" render={<Link href="/pricing" />}>
          View plans
        </Button>
      </div>
    );
  }

  const examBoard = profile?.exam_board ?? "AQA";

  const [{ data: topics }, { data: weak }, { data: quizzes }, { data: attempts }] = await Promise.all([
    supabase.from("syllabus_topics").select("topic_name").eq("exam_board", examBoard).order("topic_name"),
    supabase
      .from("student_topic_mastery")
      .select("mastery_level, syllabus_topics(topic_name)")
      .eq("student_id", user.id)
      .order("mastery_level", { ascending: true })
      .limit(4),
    supabase
      .from("quizzes")
      .select("id, source, topic_name, created_at")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("quiz_attempts")
      .select("quiz_id, score, total, created_at")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  // Best score so far for each quiz.
  const bestByQuiz = new Map<string, { score: number; total: number }>();
  for (const a of attempts ?? []) {
    const best = bestByQuiz.get(a.quiz_id);
    if (!best || a.score > best.score) bestByQuiz.set(a.quiz_id, { score: a.score, total: a.total });
  }

  const latestSessionQuiz = (quizzes ?? []).find((q) => q.source === "session");
  const suggested = (weak ?? [])
    .filter((row) => (row.mastery_level ?? 1) < 0.6)
    .map((row) => extractTopicName(row.syllabus_topics))
    .filter((t) => t !== "Unknown topic");

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <div>
        <h1 className="font-heading text-3xl font-semibold">Quick quizzes</h1>
        <p className="mt-1 text-muted-foreground">
          Five questions, instant feedback. Your results update your topic mastery.
        </p>
      </div>

      {latestSessionQuiz && (
        <Card className="glow-card flex flex-col gap-4 border-border/70 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-primary">From your last call</p>
            <h2 className="mt-1 font-heading text-lg font-semibold">
              {latestSessionQuiz.topic_name ?? "What you covered with Novus"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {bestByQuiz.has(latestSessionQuiz.id)
                ? `Best score ${bestByQuiz.get(latestSessionQuiz.id)!.score} / ${bestByQuiz.get(latestSessionQuiz.id)!.total}`
                : "Check it stuck while it's fresh."}
            </p>
          </div>
          <Button render={<Link href={`/quizzes/${latestSessionQuiz.id}`} />}>
            {bestByQuiz.has(latestSessionQuiz.id) ? "Try again" : "Start quiz"}
          </Button>
        </Card>
      )}

      <Card className="border-border/70 p-6">
        <h2 className="mb-4 font-heading text-lg font-semibold">Quiz yourself on a topic</h2>
        <TopicQuizPicker topics={(topics ?? []).map((t) => t.topic_name)} suggested={suggested} />
      </Card>

      {quizzes && quizzes.length > 0 && (
        <Card className="border-border/70 p-6">
          <h2 className="font-heading text-lg font-semibold">Your quizzes</h2>
          <ul className="mt-4 divide-y divide-border/50 text-sm">
            {quizzes.map((q) => {
              const best = bestByQuiz.get(q.id);
              return (
                <li key={q.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{q.topic_name ?? "Mixed topics"}</p>
                    <p className="text-xs text-muted-foreground">
                      {q.source === "session" ? "From a call" : "Topic quiz"} ·{" "}
                      {new Date(q.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-muted-foreground">
                      {best ? `${best.score} / ${best.total}` : "Not tried"}
                    </span>
                    <Button size="sm" variant="outline" render={<Link href={`/quizzes/${q.id}`} />}>
                      {best ? "Retry" : "Start"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
