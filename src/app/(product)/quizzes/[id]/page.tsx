import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { QuizPlayer } from "@/components/quiz-player";
import type { QuizQuestion } from "@/lib/quiz";

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Row-level security already limits this to the student's own quizzes.
  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id, source, topic_name, questions")
    .eq("id", id)
    .maybeSingle();

  const questions = (quiz?.questions as QuizQuestion[] | undefined) ?? [];
  if (!quiz || questions.length === 0) notFound();

  return (
    <div className="px-6 py-12">
      <QuizPlayer
        quizId={quiz.id}
        questions={questions}
        topicName={quiz.topic_name}
        canMakeAnother={quiz.source === "topic"}
      />
    </div>
  );
}
