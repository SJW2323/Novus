import type { SupabaseClient } from "@supabase/supabase-js";

// Shared logic for quick quizzes and spaced-repetition flashcards. Plain
// functions (no React), used by the API routes and the pages.

export const QUESTIONS_PER_QUIZ = 5;

// Each student can make this many topic quizzes a day, which keeps the cost
// of on-demand generation bounded even if someone keeps pressing the button.
export const TOPIC_QUIZZES_PER_DAY = 10;

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicName: string | null;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

// Language models put the right answer in the same position suspiciously
// often, so the options are shuffled before a quiz is saved.
function shuffleQuestion(q: QuizQuestion): QuizQuestion {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    correctIndex: order.indexOf(q.correctIndex),
  };
}

// Checks generated questions before they're saved: exactly four distinct
// options, a valid correct answer and an explanation. Anything malformed is
// dropped rather than shown to a student.
export function validateQuizQuestions(raw: unknown): QuizQuestion[] {
  if (!Array.isArray(raw)) return [];
  const questions: QuizQuestion[] = [];
  for (const item of raw) {
    const q = item as Record<string, unknown>;
    const question = cleanText(q?.question, 300);
    const explanation = cleanText(q?.explanation, 400);
    const options = Array.isArray(q?.options)
      ? q.options.map((o) => cleanText(o, 160)).filter((o): o is string => o !== null)
      : [];
    const correctIndex = typeof q?.correctIndex === "number" ? q.correctIndex : -1;
    const distinct = new Set(options.map((o) => o.toLowerCase())).size === options.length;

    if (!question || !explanation || options.length !== 4 || !distinct) continue;
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) continue;

    questions.push(
      shuffleQuestion({
        question,
        options,
        correctIndex,
        explanation,
        topicName: cleanText(q?.topicName, 80),
      }),
    );
  }
  return questions.slice(0, QUESTIONS_PER_QUIZ);
}

export function scoreAnswers(questions: QuizQuestion[], answers: unknown): { score: number; answers: (number | null)[] } {
  const given = Array.isArray(answers) ? answers : [];
  const normalized = questions.map((_, i) => {
    const a = given[i];
    return typeof a === "number" && Number.isInteger(a) && a >= 0 && a <= 3 ? a : null;
  });
  const score = questions.reduce((total, q, i) => total + (normalized[i] === q.correctIndex ? 1 : 0), 0);
  return { score, answers: normalized };
}

// Feeds quiz results into topic mastery, the same numbers the dashboard and
// past-paper generator use, so quizzes count towards what Novus knows about
// the student. A topic answered well moves up a little; one answered badly
// moves down - less than a whole tutoring session would move it.
export async function applyQuizToMastery(
  admin: SupabaseClient,
  studentId: string,
  examBoard: string,
  questions: QuizQuestion[],
  answers: (number | null)[],
) {
  const byTopic = new Map<string, { right: number; total: number }>();
  questions.forEach((q, i) => {
    if (!q.topicName) return;
    const key = q.topicName.toLowerCase();
    const entry = byTopic.get(key) ?? { right: 0, total: 0 };
    entry.total += 1;
    if (answers[i] === q.correctIndex) entry.right += 1;
    byTopic.set(key, entry);
  });
  if (byTopic.size === 0) return;

  const { data: topics } = await admin
    .from("syllabus_topics")
    .select("id, topic_name")
    .eq("exam_board", examBoard);

  for (const topic of topics ?? []) {
    const result = byTopic.get(topic.topic_name.toLowerCase());
    if (!result) continue;

    const { data: existing } = await admin
      .from("student_topic_mastery")
      .select("mastery_level, confidence, times_covered")
      .eq("student_id", studentId)
      .eq("topic_id", topic.id)
      .maybeSingle();

    // -0.1 for all wrong, +0.1 for all right.
    const delta = (result.right / result.total - 0.5) * 0.2;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));

    await admin.from("student_topic_mastery").upsert(
      {
        student_id: studentId,
        topic_id: topic.id,
        mastery_level: clamp((existing?.mastery_level ?? 0.4) + delta),
        confidence: clamp((existing?.confidence ?? 0.3) + 0.05),
        times_covered: existing?.times_covered ?? 0,
        last_reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id,topic_id" },
    );
  }
}

// ---------------------------------------------------------------------------
// Spaced repetition
// ---------------------------------------------------------------------------

// Days until the next review once a card reaches each box.
const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
export const MAX_BOX = BOX_INTERVAL_DAYS.length - 1;

export function nextReview(box: number, knewIt: boolean, now = new Date()) {
  const newBox = knewIt ? Math.min(MAX_BOX, box + 1) : 0;
  // A card they didn't know comes back in ten minutes, so it reappears
  // later in the same study session rather than tomorrow.
  const delayMs = knewIt ? BOX_INTERVAL_DAYS[newBox] * 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
  return { box: newBox, dueAt: new Date(now.getTime() + delayMs).toISOString() };
}
