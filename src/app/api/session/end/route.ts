import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeSession } from "@/lib/finalize-session";

// The wrap-up makes two or three Claude calls back to back, which can take
// longer than a platform's default function timeout.
export const maxDuration = 60;

export async function POST(request: Request) {
  // Sent either as JSON from the hang-up button or as a beacon when the tab
  // closes; a beacon body arrives as plain text, so parse it by hand.
  const raw = await request.text();
  let sessionId: string | undefined;
  try {
    sessionId = (JSON.parse(raw) as { sessionId?: string }).sessionId;
  } catch {
    sessionId = undefined;
  }

  if (!sessionId) {
    return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("id, student_id")
    .eq("id", sessionId)
    .single();

  if (!session || session.student_id !== user.id) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const result = await finalizeSession(createAdminClient(), sessionId, user.id);
  return NextResponse.json(result);
}
