import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { QuizPlayer } from "@/components/quiz-player";
import type { QuizQuestion } from "@/lib/quiz";
import { findTopicResource } from "@/lib/resources";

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

  // Notes pages for the topics this quiz covers, so the results screen can
  // point straight at the right page for anything the student got wrong.
  const { data: profile } = await supabase.from("profiles").select("exam_board").eq("id", user.id).maybeSingle();
  const topics = [...new Set([quiz.topic_name, ...questions.map((q) => q.topicName)].filter((t): t is string => Boolean(t)))];
  const notes: Record<string, string> = {};
  if (profile?.exam_board) {
    for (const topic of topics) {
      const page = await findTopicResource(profile.exam_board, topic);
      if (page) notes[topic] = page.slug;
    }
  }

  return (
    <div className="px-6 py-12">
      <QuizPlayer
        quizId={quiz.id}
        questions={questions}
        topicName={quiz.topic_name}
        canMakeAnother={quiz.source === "topic"}
        notes={notes}
      />
    </div>
  );
}
