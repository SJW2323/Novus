import { NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildSystemPromptForStudent } from "@/lib/tutor-context";
import { createAnamSessionToken } from "@/lib/anam";
import { TIERS, hasActivePlan, sessionWindowStart } from "@/lib/stripe";
import { finalizeStaleSessions } from "@/lib/finalize-session";
import { logError } from "@/lib/log-error";

export const TRIAL_SECONDS = 120;

// Hard cap on a paid call's length on Anam's side, as a backstop for a tab
// left open. Generous enough that no real lesson hits it.
const PAID_SESSION_MAX_SECONDS = 60 * 60;

// Leaves time for the after() clean-up below, which may summarise an old
// call with Claude once the response has gone.
export const maxDuration = 60;

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const admin = createAdminClient();

  // Tidy up any earlier call that was never hung up properly, so it still
  // updates the student's memory - after the response, so it never slows
  // down connecting this call.
  after(() => finalizeStaleSessions(admin, user.id));

  const { data: profile } = await admin
    .from("profiles")
    .select("bonus_sessions, trial_used")
    .eq("id", user.id)
    .maybeSingle();

  let usingBonusSession = false;
  let isTrial = false;

  if (profile && profile.bonus_sessions > 0) {
    const { data: consumed } = await admin
      .from("profiles")
      .update({ bonus_sessions: profile.bonus_sessions - 1 })
      .eq("id", user.id)
      .eq("bonus_sessions", profile.bonus_sessions)
      .select("id")
      .maybeSingle();
    usingBonusSession = !!consumed;
  }

  if (!usingBonusSession) {
    const { data: subscription } = await admin
      .from("subscriptions")
      .select("tier, status")
      .eq("student_id", user.id)
      .maybeSingle();

    if (!hasActivePlan(subscription)) {
      if (profile?.trial_used) {
        return NextResponse.json(
          {
            error: "Your free trial has been used. Subscribe to keep talking to Novus.",
            code: "NO_SUBSCRIPTION",
          },
          { status: 402 },
        );
      }

      // First-ever session for this account: a one-time, time-boxed free
      // trial instead of an outright block. The update's WHERE clause makes
      // this atomic against a double-submit racing to claim two trials.
      const { data: claimed } = await admin
        .from("profiles")
        .update({ trial_used: true })
        .eq("id", user.id)
        .eq("trial_used", false)
        .select("id")
        .maybeSingle();

      if (!claimed) {
        return NextResponse.json(
          {
            error: "Your free trial has been used. Subscribe to keep talking to Novus.",
            code: "NO_SUBSCRIPTION",
          },
          { status: 402 },
        );
      }

      isTrial = true;
    } else {
      const tierConfig = TIERS[subscription.tier];

      if (tierConfig.sessionsPerWeek !== null) {
        // Calls that failed to connect don't use up the allowance.
        const { count } = await admin
          .from("sessions")
          .select("id", { count: "exact", head: true })
          .eq("student_id", user.id)
          .neq("status", "error")
          .gte("started_at", sessionWindowStart());

        if ((count ?? 0) >= tierConfig.sessionsPerWeek) {
          return NextResponse.json(
            {
              error: `You've used all ${tierConfig.sessionsPerWeek} session${tierConfig.sessionsPerWeek === 1 ? "" : "s"} on your ${tierConfig.label} plan in the last 7 days. Your next one frees up soon, or upgrade for more.`,
              code: "LIMIT_REACHED",
            },
            { status: 402 },
          );
        }
      }
    }
  }

  const systemPrompt = await buildSystemPromptForStudent(supabase, user.id);

  const { data: session, error: sessionError } = await admin
    .from("sessions")
    .insert({ student_id: user.id, status: "active", system_prompt: systemPrompt })
    .select("id")
    .single();

  if (sessionError || !session) {
    await logError("session/start", "Couldn't create the call record", { detail: sessionError?.message, studentId: user.id });
    return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
  }

  try {
    const sessionToken = await createAnamSessionToken({
      systemPrompt,
      // A little headroom over the trial clock so the browser's own timer,
      // which shows the "trial ended" screen, always fires first.
      maxSessionLengthSeconds: isTrial ? TRIAL_SECONDS + 15 : PAID_SESSION_MAX_SECONDS,
    });
    return NextResponse.json({
      sessionToken,
      sessionId: session.id,
      isTrial,
      trialSeconds: isTrial ? TRIAL_SECONDS : undefined,
    });
  } catch (err) {
    await admin.from("sessions").update({ status: "error" }).eq("id", session.id);
    await logError("session/start", "The avatar service (Anam) didn't start the call", { detail: err, studentId: user.id });
    return NextResponse.json({ error: "Failed to start session" }, { status: 502 });
  }
}
