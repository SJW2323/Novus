import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePastPaper } from "@/lib/claude";
import { extractTopicName } from "@/lib/utils";
import { hasActivePlan } from "@/lib/stripe";

const PAPERS_PER_DAY = 3;

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const [{ data: subscription }, { data: profile }] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("tier, status")
      .eq("student_id", user.id)
      .maybeSingle(),
    supabase.from("profiles").select("exam_board").eq("id", user.id).single(),
  ]);

  if (!hasActivePlan(subscription) || subscription.tier !== "gold") {
    return NextResponse.json(
      { error: "Tailored past papers are a Gold plan feature.", code: "NOT_GOLD" },
      { status: 402 },
    );
  }

  // Each paper is a large AI request, so cap how many a student makes a day.
  const { count: madeToday } = await supabase
    .from("past_papers")
    .select("id", { count: "exact", head: true })
    .eq("student_id", user.id)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if ((madeToday ?? 0) >= PAPERS_PER_DAY) {
    return NextResponse.json(
      { error: `You've made ${PAPERS_PER_DAY} papers in the last day. Work through those first, then come back for a new one.`, code: "LIMIT_REACHED" },
      { status: 429 },
    );
  }

  const examBoard = profile?.exam_board ?? "AQA";

  const { data: masteryRows } = await supabase
    .from("student_topic_mastery")
    .select("mastery_level, syllabus_topics(topic_name)")
    .eq("student_id", user.id);

  const weakTopics = (masteryRows ?? [])
    .filter((r) => (r.mastery_level ?? 0) < 0.6)
    .map((r) => extractTopicName(r.syllabus_topics));
  const strongTopics = (masteryRows ?? [])
    .filter((r) => (r.mastery_level ?? 0) >= 0.8)
    .map((r) => extractTopicName(r.syllabus_topics));

  const questions = await generatePastPaper({ examBoard, weakTopics, strongTopics });

  if (questions.length === 0) {
    return NextResponse.json({ error: "Failed to generate a paper" }, { status: 502 });
  }

  const admin = createAdminClient();
  const { data: paper, error } = await admin
    .from("past_papers")
    .insert({ student_id: user.id, exam_board: examBoard, questions })
    .select("id, exam_board, questions, created_at")
    .single();

  if (error || !paper) {
    console.error("[past-papers/generate] failed to save paper:", error?.message);
    return NextResponse.json({ error: "Failed to save paper" }, { status: 500 });
  }

  return NextResponse.json({ paper });
}
