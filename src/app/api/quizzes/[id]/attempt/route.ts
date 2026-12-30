import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { applyQuizToMastery, scoreAnswers, type QuizQuestion } from "@/lib/quiz";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { answers } = (await request.json().catch(() => ({}))) as { answers?: unknown };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const [{ data: quiz }, { data: profile }] = await Promise.all([
    supabase.from("quizzes").select("id, student_id, questions").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("exam_board").eq("id", user.id).maybeSingle(),
  ]);

  if (!quiz || quiz.student_id !== user.id) {
    return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
  }

  // Scored here from the saved quiz, not trusted from the browser.
  const questions = quiz.questions as QuizQuestion[];
  const result = scoreAnswers(questions, answers);

  const admin = createAdminClient();
  const { error } = await admin.from("quiz_attempts").insert({
    quiz_id: quiz.id,
    student_id: user.id,
    answers: result.answers,
    score: result.score,
    total: questions.length,
  });
  if (error) {
    console.error("[quizzes/attempt] insert failed:", error.message);
    return NextResponse.json({ error: "Couldn't save your result." }, { status: 500 });
  }

  await applyQuizToMastery(admin, user.id, profile?.exam_board ?? "AQA", questions, result.answers).catch((err) =>
    console.error("[quizzes/attempt] mastery update failed:", err),
  );

  return NextResponse.json({ score: result.score, total: questions.length });
}
