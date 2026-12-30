import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildSystemPromptForStudent } from "@/lib/tutor-context";
import { streamTutorReply } from "@/lib/claude";
import { logError } from "@/lib/log-error";

// Sessions aren't otherwise time-boxed once started (only the free trial has
// a clock), so this is what stops a single session from becoming an
// unbounded number of paid Claude API calls if a script hammers this route
// directly instead of going through the actual call UI.
const MAX_TURNS_PER_SESSION = 60;

// How much conversation history actually gets sent to Claude each turn. A
// long call would otherwise send a growing transcript on every message,
// adding latency (and cost) turn over turn. Long-term memory across sessions
// already lives in learning_profile; within one call, the recent exchanges
// are what the model needs to stay coherent.
const MAX_HISTORY_MESSAGES = 30;

// Appended to a tutor line the student talked over, so the next turn knows
// it was cut short (the system prompt explains the marker to Claude).
const CUT_OFF_MARKER = " [cut off]";

export const maxDuration = 60;

export async function POST(request: Request) {
  const { sessionId, studentUtterance, kickoff, previousReplyInterrupted } =
    (await request.json()) as {
      sessionId?: string;
      studentUtterance?: string;
      kickoff?: boolean;
      // The browser saw the avatar get talked over while still speaking the
      // last reply, after its text had already finished streaming here.
      previousReplyInterrupted?: boolean;
    };

  const utterance = studentUtterance?.trim() ?? "";

  if (!sessionId || (!kickoff && !utterance)) {
    return NextResponse.json({ error: "Missing sessionId or studentUtterance" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const [{ data: session }, { data: priorMessages }] = await Promise.all([
    supabase
      .from("sessions")
      // "*" so this works before and after the allowed_seconds column exists.
      .select("*")
      .eq("id", sessionId)
      .single(),
    supabase
      .from("session_messages")
      .select("id, role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true }),
  ]);

  if (!session || session.student_id !== user.id) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  if (session.status !== "active") {
    return NextResponse.json({ error: "This session has ended." }, { status: 409 });
  }

  // Past the call's time allowance (plus a short grace), no more AI replies:
  // a tab that keeps the call open can't keep running up the bill.
  const allowed = (session as { allowed_seconds?: number | null }).allowed_seconds ?? 3600;
  const elapsed = (Date.now() - new Date(session.started_at as string).getTime()) / 1000;
  if (elapsed > allowed + 60) {
    return NextResponse.json({ error: "This call's time is up.", code: "TIME_UP" }, { status: 409 });
  }

  const allMessages = priorMessages ?? [];

  // The opening greeting is only ever spoken once per call - a reconnect or
  // double-fire must not make the tutor say hello again mid-conversation.
  if (kickoff && allMessages.length > 0) {
    return new Response("", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const studentTurns = allMessages.filter((m) => m.role === "student").length;
  if (studentTurns >= MAX_TURNS_PER_SESSION) {
    return NextResponse.json(
      { error: "This session has reached its length limit. Start a new session to keep going." },
      { status: 429 },
    );
  }

  const admin = createAdminClient();

  if (previousReplyInterrupted) {
    const lastTutor = [...allMessages].reverse().find((m) => m.role === "tutor");
    if (lastTutor && !lastTutor.content.endsWith(CUT_OFF_MARKER)) {
      lastTutor.content = `${lastTutor.content}${CUT_OFF_MARKER}`;
      await admin
        .from("session_messages")
        .update({ content: lastTutor.content })
        .eq("id", lastTutor.id);
    }
  }

  // Save the student's line before Claude answers, not after: if they talk
  // again (or the reply fails) the next turn must still see what they said,
  // and in the right order.
  const turnStartedAt = new Date();
  if (!kickoff) {
    await admin.from("session_messages").insert({
      session_id: sessionId,
      role: "student",
      content: utterance,
      created_at: turnStartedAt.toISOString(),
    });
  }

  const history = allMessages.slice(-MAX_HISTORY_MESSAGES).map((m) => ({
    role: m.role === "student" ? ("user" as const) : ("assistant" as const),
    content: m.content,
  }));
  if (!kickoff) history.push({ role: "user", content: utterance });

  // Sessions created before this was cached on the row (or if it somehow
  // wasn't set) fall back to recomputing it, rather than failing the call.
  const systemPrompt = session.system_prompt ?? (await buildSystemPromptForStudent(supabase, user.id));

  // The browser aborts this request when the student starts talking over the
  // tutor; stop generating straight away instead of paying for a reply that
  // will never be heard.
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const claudeStream = streamTutorReply({ systemPrompt, history, signal: abort.signal });

  const encoder = new TextEncoder();
  let fullReply = "";

  const stream = new ReadableStream({
    async start(controller) {
      claudeStream.on("text", (delta) => {
        fullReply += delta;
        try {
          controller.enqueue(encoder.encode(delta));
        } catch {
          // the client has gone; keep collecting so the partial reply is saved
        }
      });

      let interrupted = false;
      try {
        await claudeStream.done();
      } catch (err) {
        interrupted = abort.signal.aborted;
        if (!interrupted) await logError("tutor/turn", "Claude failed partway through a reply", { detail: err, studentId: user.id });
      }

      const reply = fullReply.trim();
      if (reply) {
        // Timestamped just after the student line this answers, so it sorts
        // into the right place even if the student's next line was saved
        // while this one was still finishing.
        await admin.from("session_messages").insert({
          session_id: sessionId,
          role: "tutor",
          content: interrupted ? `${reply}${CUT_OFF_MARKER}` : reply,
          created_at: new Date(turnStartedAt.getTime() + 1).toISOString(),
        });
      }

      try {
        controller.close();
      } catch {
        // already closed by the client disconnecting
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
