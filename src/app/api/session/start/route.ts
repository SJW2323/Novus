import { NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildSystemPromptForStudent } from "@/lib/tutor-context";
import { createAnamSessionToken } from "@/lib/anam";
import { hasActivePlan } from "@/lib/stripe";
import { finalizeStaleSessions } from "@/lib/finalize-session";
import { logError, logErrorOnce } from "@/lib/log-error";
import { activeCallCount, getUsageLimits, paidCallAllowance, secondsUsedSince, startOfMonth } from "@/lib/usage";

export const TRIAL_SECONDS = 120;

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

  const limits = await getUsageLimits(admin);

  // Site-wide safety limits first, before any allowance is used up.
  const [monthSeconds, liveCalls] = await Promise.all([
    secondsUsedSince(admin, null, startOfMonth()),
    activeCallCount(admin),
  ]);
  const monthMinutes = monthSeconds / 60;
  if (limits.monthlyMinuteBudget > 0 && monthMinutes >= limits.monthlyMinuteBudget) {
    await logErrorOnce(
      "usage",
      `Calls are paused: this month's safety budget of ${limits.monthlyMinuteBudget} call minutes is used up. Raise it in Admin > Usage & limits.`,
    );
    return NextResponse.json(
      {
        error: "Calls with Novus are paused for a short while. Your quizzes, flashcards and notes all still work, and we'll have calls back soon.",
        code: "PAUSED",
      },
      { status: 503 },
    );
  }
  if (limits.monthlyMinuteBudget > 0 && monthMinutes >= limits.monthlyMinuteBudget * 0.8) {
    after(() =>
      logErrorOnce(
        "usage",
        `Heads up: ${Math.round(monthMinutes)} of this month's ${limits.monthlyMinuteBudget} call minutes are used (80%+). Calls stop at the limit.`,
        24,
      ),
    );
  }
  if (liveCalls >= limits.maxConcurrentCalls) {
    await logErrorOnce("usage", `A student couldn't start a call: all ${limits.maxConcurrentCalls} call slots were in use.`, 1);
    return NextResponse.json(
      { error: "Novus is with a lot of students right now. Try again in a few minutes.", code: "BUSY" },
      { status: 503 },
    );
  }

  const [{ data: profile }, { data: subscription }] = await Promise.all([
    admin.from("profiles").select("bonus_sessions, trial_used").eq("id", user.id).maybeSingle(),
    admin.from("subscriptions").select("tier, status").eq("student_id", user.id).maybeSingle(),
  ]);

  // Uses one free bonus call (from referrals or the admin area), atomically.
  async function claimBonus() {
    if (!profile || profile.bonus_sessions <= 0) return false;
    const { data: consumed } = await admin
      .from("profiles")
      .update({ bonus_sessions: profile.bonus_sessions - 1 })
      .eq("id", user!.id)
      .eq("bonus_sessions", profile.bonus_sessions)
      .select("id")
      .maybeSingle();
    return !!consumed;
  }

  let isTrial = false;
  let callSeconds: number;

  if (hasActivePlan(subscription)) {
    // The plan's allowance first; a bonus call only once that's used up.
    const allowance = await paidCallAllowance(admin, user.id, subscription.tier, limits);
    if (allowance.ok) {
      callSeconds = allowance.seconds;
    } else if (await claimBonus()) {
      callSeconds = limits.bonusCallMinutes * 60;
    } else {
      return NextResponse.json({ error: allowance.message, code: "LIMIT_REACHED" }, { status: 402 });
    }
  } else if (await claimBonus()) {
    callSeconds = limits.bonusCallMinutes * 60;
  } else {
    if (profile?.trial_used) {
      return NextResponse.json(
        { error: "Your free trial has been used. Subscribe to keep talking to Novus.", code: "NO_SUBSCRIPTION" },
        { status: 402 },
      );
    }
    // First-ever call for this account: a one-time, time-boxed free trial.
    // The WHERE clause makes this atomic against a double-submit.
    const { data: claimed } = await admin
      .from("profiles")
      .update({ trial_used: true })
      .eq("id", user.id)
      .eq("trial_used", false)
      .select("id")
      .maybeSingle();
    if (!claimed) {
      return NextResponse.json(
        { error: "Your free trial has been used. Subscribe to keep talking to Novus.", code: "NO_SUBSCRIPTION" },
        { status: 402 },
      );
    }
    isTrial = true;
    callSeconds = TRIAL_SECONDS;
  }

  const systemPrompt = await buildSystemPromptForStudent(supabase, user.id);

  const row = { student_id: user.id, status: "active", system_prompt: systemPrompt, allowed_seconds: callSeconds };
  let { data: session, error: sessionError } = await admin.from("sessions").insert(row).select("id").single();
  if (sessionError?.message.includes("allowed_seconds")) {
    // Before the 0015 SQL has been run there's no allowed_seconds column yet.
    // Anam still enforces the limit, so start the call without recording it.
    const { allowed_seconds: _unused, ...withoutLimit } = row;
    void _unused;
    ({ data: session, error: sessionError } = await admin.from("sessions").insert(withoutLimit).select("id").single());
  }

  if (sessionError || !session) {
    await logError("session/start", "Couldn't create the call record", { detail: sessionError?.message, studentId: user.id });
    return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
  }

  try {
    const sessionToken = await createAnamSessionToken({
      systemPrompt,
      // Anam ends the call itself at the limit, so it can't run on (and cost
      // money) even if the browser tab is left open. A little headroom so the
      // browser's own timer, which says goodbye properly, fires first.
      maxSessionLengthSeconds: callSeconds + 15,
    });
    return NextResponse.json({
      sessionToken,
      sessionId: session.id,
      isTrial,
      trialSeconds: isTrial ? TRIAL_SECONDS : undefined,
      callSeconds,
    });
  } catch (err) {
    await admin.from("sessions").update({ status: "error" }).eq("id", session.id);
    await logError("session/start", "The avatar service (Anam) didn't start the call", { detail: err, studentId: user.id });
    return NextResponse.json({ error: "Failed to start session" }, { status: 502 });
  }
}
