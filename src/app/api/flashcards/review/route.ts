import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { nextReview } from "@/lib/quiz";

export async function POST(request: Request) {
  const { cardId, knewIt } = (await request.json().catch(() => ({}))) as {
    cardId?: string;
    knewIt?: boolean;
  };

  if (!cardId || typeof knewIt !== "boolean") {
    return NextResponse.json({ error: "Missing cardId or knewIt" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data: card } = await supabase
    .from("flashcards")
    .select("id, student_id, box, times_reviewed, times_correct")
    .eq("id", cardId)
    .maybeSingle();

  if (!card || card.student_id !== user.id) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  const { box, dueAt } = nextReview(card.box ?? 0, knewIt);
  const { error } = await createAdminClient()
    .from("flashcards")
    .update({
      box,
      due_at: dueAt,
      last_reviewed_at: new Date().toISOString(),
      times_reviewed: (card.times_reviewed ?? 0) + 1,
      times_correct: (card.times_correct ?? 0) + (knewIt ? 1 : 0),
    })
    .eq("id", card.id)
    .eq("student_id", user.id);

  if (error) {
    console.error("[flashcards/review] update failed:", error.message);
    return NextResponse.json({ error: "Couldn't save that review." }, { status: 500 });
  }
  return NextResponse.json({ box, dueAt });
}
