import type { SupabaseClient } from "@supabase/supabase-js";
import { summarizeSession, generateFlashcards, generateQuiz, type LearningProfile } from "@/lib/claude";
import { validateQuizQuestions } from "@/lib/quiz";
import { logError } from "@/lib/log-error";

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

// Runs the end-of-call wrap-up: summary, learning profile, topic mastery and
// flashcards. It's shared by the hang-up button, the tab-closed beacon and
// the clean-up of calls that were never closed, so it must be safe to call
// more than once for the same session - the first caller claims the session
// by flipping it out of "active", and every later caller finds nothing to do.
export async function finalizeSession(
  admin: SupabaseClient,
  sessionId: string,
  studentId: string,
): Promise<{ ok: true; skipped?: string }> {
  const { data: claimed } = await admin
    .from("sessions")
    .update({ status: "completed", ended_at: new Date().toISOString() })
    .eq("id", sessionId)
    .eq("student_id", studentId)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (!claimed) return { ok: true, skipped: "already finalized" };

  const { data: profile } = await admin
    .from("profiles")
    .select("exam_board")
    .eq("id", studentId)
    .single();

  const [{ data: messages }, { data: existingProfile }, { data: topics }, { data: subscription }] =
    await Promise.all([
      admin
        .from("session_messages")
        .select("role, content")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true }),
      admin
        .from("learning_profile")
        .select("style_notes, pacing_notes, engagement_notes, raw_summary")
        .eq("student_id", studentId)
        .maybeSingle(),
      admin
        .from("syllabus_topics")
        .select("id, topic_name")
        .eq("exam_board", profile?.exam_board ?? "AQA"),
      admin
        .from("subscriptions")
        .select("tier, status")
        .eq("student_id", studentId)
        .maybeSingle(),
    ]);

  // A call where the student never actually said anything (only the tutor's
  // greeting) has nothing worth summarising.
  if (!messages || !messages.some((m) => m.role === "student")) {
    return { ok: true, skipped: "empty session" };
  }

  const transcript = messages.map((m) => ({
    role: m.role === "student" ? ("user" as const) : ("assistant" as const),
    content: m.content,
  }));
  const knownTopics = (topics ?? []).map((t) => t.topic_name);

  const existingLearningProfile: LearningProfile | null = existingProfile
    ? {
        styleNotes: (existingProfile.style_notes as Record<string, unknown>) ?? {},
        pacingNotes: existingProfile.pacing_notes,
        engagementNotes: existingProfile.engagement_notes,
        rawSummary: existingProfile.raw_summary,
      }
    : null;

  const summary = await summarizeSession({
    transcript,
    existingProfile: existingLearningProfile,
    knownTopics,
  });

  await admin.from("learning_profile").upsert(
    {
      student_id: studentId,
      style_notes: {
        ...(existingLearningProfile?.styleNotes ?? {}),
        ...summary.styleNotes,
      },
      pacing_notes: summary.pacingNotes || existingLearningProfile?.pacingNotes || null,
      engagement_notes:
        summary.engagementNotes || existingLearningProfile?.engagementNotes || null,
      raw_summary: summary.summary,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "student_id" },
  );

  for (const covered of summary.topicsCovered) {
    const topic = (topics ?? []).find(
      (t) => t.topic_name.toLowerCase() === covered.topicName.toLowerCase(),
    );
    if (!topic) continue;

    const { data: existingMastery } = await admin
      .from("student_topic_mastery")
      .select("mastery_level, confidence, times_covered")
      .eq("student_id", studentId)
      .eq("topic_id", topic.id)
      .maybeSingle();

    await admin.from("student_topic_mastery").upsert(
      {
        student_id: studentId,
        topic_id: topic.id,
        mastery_level: clamp((existingMastery?.mastery_level ?? 0.4) + covered.masteryDelta, 0, 1),
        confidence: clamp((existingMastery?.confidence ?? 0.3) + 0.15, 0, 1),
        times_covered: (existingMastery?.times_covered ?? 0) + 1,
        last_reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id,topic_id" },
    );
  }

  const hasPlan = subscription?.status === "active" || subscription?.status === "trialing";
  const hasFlashcards = hasPlan && (subscription.tier === "silver" || subscription.tier === "gold");

  // A quick quiz on what the call covered, on every paid plan, made at the
  // same time as the flashcards so both are ready on the dashboard.
  const quizJob = hasPlan
    ? generateQuiz({ examBoard: profile?.exam_board ?? "AQA", transcript, knownTopics })
        .then(async (raw) => {
          const questions = validateQuizQuestions(raw);
          if (questions.length < 3) {
            console.error("[finalizeSession] quiz had too few valid questions for", sessionId);
            return;
          }
          const { error } = await admin.from("quizzes").insert({
            student_id: studentId,
            session_id: sessionId,
            source: "session",
            topic_name: summary.topicsCovered[0]?.topicName ?? null,
            questions,
          });
          if (error) console.error("[finalizeSession] quiz insert failed:", error.message);
        })
        .catch((err) => console.error("[finalizeSession] quiz generation failed:", err))
    : Promise.resolve();

  if (hasFlashcards) {
    const cards = await generateFlashcards({ transcript, knownTopics });
    if (cards.length > 0) {
      const { error } = await admin.from("flashcards").insert(
        cards.map((card) => ({
          student_id: studentId,
          session_id: sessionId,
          topic_name: card.topicName,
          front: card.front,
          back: card.back,
        })),
      );
      if (error) console.error("[finalizeSession] flashcard insert failed:", error.message);
    } else {
      console.error("[finalizeSession] generateFlashcards returned 0 cards for", sessionId);
    }
  }

  await quizJob;

  const { error: summaryError } = await admin.from("session_summaries").insert({
    session_id: sessionId,
    summary: summary.summary,
    topics_covered: summary.topicsCovered,
    mastery_deltas: Object.fromEntries(
      summary.topicsCovered.map((t) => [t.topicName, t.masteryDelta]),
    ),
  });
  if (summaryError) await logError("finalizeSession", "Couldn't save the call summary", { detail: summaryError.message, studentId });

  return { ok: true };
}

// Calls that were never hung up properly (browser crashed, laptop lid shut,
// network dropped before the beacon got out) would otherwise stay "active"
// forever and never update the student's memory. Anything still active this
// long after it started can't be a live call any more.
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export async function finalizeStaleSessions(admin: SupabaseClient, studentId: string) {
  const cutoff = new Date(Date.now() - STALE_AFTER_MS).toISOString();
  const { data: stale } = await admin
    .from("sessions")
    .select("id")
    .eq("student_id", studentId)
    .eq("status", "active")
    .lt("started_at", cutoff)
    .limit(5);

  for (const session of stale ?? []) {
    try {
      await finalizeSession(admin, session.id, studentId);
    } catch (err) {
      await logError("finalizeSession", "Couldn't wrap up an abandoned call", { detail: { session: session.id, err: String(err) } });
    }
  }
}
