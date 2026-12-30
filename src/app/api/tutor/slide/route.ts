import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateTutorSlide } from "@/lib/claude";
import { validateSlide } from "@/lib/diagrams/validate";
import { logError } from "@/lib/log-error";

export async function POST(request: Request) {
  const { sessionId, studentUtterance, tutorReply, previousSlide } = (await request.json()) as {
    sessionId?: string;
    studentUtterance?: string;
    tutorReply?: string;
    previousSlide?: unknown;
  };

  if (!sessionId || !tutorReply?.trim()) {
    return NextResponse.json({ error: "Missing sessionId or tutorReply" }, { status: 400 });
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

  try {
    const decision = await generateTutorSlide({
      studentUtterance: (studentUtterance ?? "").slice(0, 2000),
      tutorReply: tutorReply.slice(0, 3000),
      // Comes from the browser, so it's checked like anything else before
      // it's shown to Claude.
      previousSlide: validateSlide(previousSlide),
    });

    if (!decision) {
      return NextResponse.json({ error: "Failed to generate slide" }, { status: 502 });
    }
    return NextResponse.json(decision);
  } catch (err) {
    await logError("tutor/slide", "Couldn't draw a whiteboard slide", { detail: err });
    return NextResponse.json({ error: "Failed to generate slide" }, { status: 502 });
  }
}
