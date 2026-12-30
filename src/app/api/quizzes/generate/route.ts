import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateQuiz } from "@/lib/claude";
import { hasActivePlan } from "@/lib/stripe";
import { TOPIC_QUIZZES_PER_DAY, validateQuizQuestions } from "@/lib/quiz";
import { logError } from "@/lib/log-error";

export const maxDuration = 60;

export async function POST(request: Request) {
  const { topicName } = (await request.json().catch(() => ({}))) as { topicName?: string };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const [{ data: subscription }, { data: profile }] = await Promise.all([
    supabase.from("subscriptions").select("tier, status").eq("student_id", user.id).maybeSingle(),
    supabase.from("profiles").select("exam_board").eq("id", user.id).maybeSingle(),
  ]);

  if (!hasActivePlan(subscription)) {
    return NextResponse.json(
      { error: "Quick quizzes come with every Novus plan.", code: "NO_SUBSCRIPTION" },
      { status: 402 },
    );
  }

  const examBoard = profile?.exam_board ?? "AQA";
  const { data: topics } = await supabase
    .from("syllabus_topics")
    .select("topic_name")
    .eq("exam_board", examBoard);
  const knownTopics = (topics ?? []).map((t) => t.topic_name);

  // Only quiz on topics from the student's own specification - this is also
  // what stops the box being used to make Claude write about anything at all.
  const topic = knownTopics.find((t) => t.toLowerCase() === topicName?.trim().toLowerCase());
  if (!topic) {
    return NextResponse.json({ error: "Pick a topic from your specification." }, { status: 400 });
  }

  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("quizzes")
    .select("id", { count: "exact", head: true })
    .eq("student_id", user.id)
    .eq("source", "topic")
    .gte("created_at", since);

  if ((count ?? 0) >= TOPIC_QUIZZES_PER_DAY) {
    return NextResponse.json(
      { error: `You've made ${TOPIC_QUIZZES_PER_DAY} quizzes today. Try your flashcards, or come back tomorrow.` },
      { status: 429 },
    );
  }

  try {
    const questions = validateQuizQuestions(await generateQuiz({ examBoard, topicName: topic, knownTopics }));
    if (questions.length < 3) {
      return NextResponse.json({ error: "Couldn't write a good quiz just now. Please try again." }, { status: 502 });
    }

    const { data: quiz, error } = await admin
      .from("quizzes")
      .insert({ student_id: user.id, source: "topic", topic_name: topic, questions })
      .select("id")
      .single();

    if (error || !quiz) {
      console.error("[quizzes/generate] insert failed:", error?.message);
      return NextResponse.json({ error: "Couldn't save the quiz. Please try again." }, { status: 500 });
    }
    return NextResponse.json({ quizId: quiz.id });
  } catch (err) {
    await logError("quizzes/generate", "Couldn't write a quiz", { detail: err, studentId: user.id });
    return NextResponse.json({ error: "Couldn't write a quiz just now. Please try again." }, { status: 502 });
  }
}
