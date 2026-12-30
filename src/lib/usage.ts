import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tier } from "@/lib/stripe";

// Every minute on a call costs real money (the avatar plus the AI), so every
// plan has a weekly allowance of call minutes, and the whole site has a
// monthly safety budget. Defaults are below; the admin area can change them.

export interface TierLimits {
  weeklyMinutes: number;
  dailyMinutes: number | null;
  maxCallMinutes: number;
}

export interface UsageLimits {
  tiers: Record<Tier, TierLimits>;
  bonusCallMinutes: number;
  // All students together, per calendar month. New calls stop past this.
  monthlyMinuteBudget: number;
  // Calls at the same moment. Anam plans cap this (Growth allows 5).
  maxConcurrentCalls: number;
  // Our estimate of what one call minute costs, for the admin area's figures.
  costPerMinuteGBP: number;
}

export const DEFAULT_LIMITS: UsageLimits = {
  tiers: {
    bronze: { weeklyMinutes: 30, dailyMinutes: null, maxCallMinutes: 30 },
    silver: { weeklyMinutes: 60, dailyMinutes: null, maxCallMinutes: 30 },
    gold: { weeklyMinutes: 90, dailyMinutes: 45, maxCallMinutes: 45 },
  },
  bonusCallMinutes: 20,
  monthlyMinuteBudget: 2000,
  maxConcurrentCalls: 5,
  costPerMinuteGBP: 0.13,
};

const SETTINGS_KEY = "usage_limits";
const MIN_START_SECONDS = 120;
const HOUR = 60 * 60 * 1000;

const num = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

// Keeps anything stored in the database within sensible bounds.
export function sanitizeLimits(input: unknown): UsageLimits {
  const raw = (input && typeof input === "object" ? input : {}) as Partial<UsageLimits>;
  const tiers = {} as Record<Tier, TierLimits>;
  for (const tier of ["bronze", "silver", "gold"] as Tier[]) {
    const d = DEFAULT_LIMITS.tiers[tier];
    const t = (raw.tiers?.[tier] ?? {}) as Partial<TierLimits>;
    const daily = t.dailyMinutes === null ? null : num(t.dailyMinutes, d.dailyMinutes ?? 0, 0, 600) || null;
    tiers[tier] = {
      weeklyMinutes: num(t.weeklyMinutes, d.weeklyMinutes, 0, 3000),
      dailyMinutes: t.dailyMinutes === undefined ? d.dailyMinutes : daily,
      maxCallMinutes: num(t.maxCallMinutes, d.maxCallMinutes, 5, 60),
    };
  }
  return {
    tiers,
    bonusCallMinutes: num(raw.bonusCallMinutes, DEFAULT_LIMITS.bonusCallMinutes, 5, 60),
    monthlyMinuteBudget: num(raw.monthlyMinuteBudget, DEFAULT_LIMITS.monthlyMinuteBudget, 0, 1_000_000),
    maxConcurrentCalls: num(raw.maxConcurrentCalls, DEFAULT_LIMITS.maxConcurrentCalls, 1, 1000),
    costPerMinuteGBP: num(raw.costPerMinuteGBP, DEFAULT_LIMITS.costPerMinuteGBP, 0, 10),
  };
}

export async function getUsageLimits(admin: SupabaseClient): Promise<UsageLimits> {
  try {
    const { data } = await admin.from("app_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
    return sanitizeLimits(data?.value);
  } catch {
    return DEFAULT_LIMITS;
  }
}

export async function saveUsageLimits(admin: SupabaseClient, limits: UsageLimits) {
  return admin
    .from("app_settings")
    .upsert({ key: SETTINGS_KEY, value: limits, updated_at: new Date().toISOString() }, { onConflict: "key" });
}

interface SessionTimes {
  started_at: string;
  ended_at: string | null;
  allowed_seconds: number | null;
  status: string;
}

// Seconds a call has used: until it ended, or until now if it's still going,
// never more than it was allowed (or an hour for older calls).
export function sessionSeconds(s: SessionTimes, now = new Date()) {
  if (s.status === "error") return 0;
  const start = new Date(s.started_at).getTime();
  const end = s.ended_at ? new Date(s.ended_at).getTime() : now.getTime();
  const cap = (s.allowed_seconds ?? 3600) + 30;
  // A call left "active" for hours (a crashed tab) counts only up to its cap.
  return Math.max(0, Math.min(cap, (end - start) / 1000));
}

export async function secondsUsedSince(admin: SupabaseClient, studentId: string | null, since: Date) {
  const run = (columns: string) => {
    let query = admin.from("sessions").select(columns).gte("started_at", since.toISOString()).neq("status", "error");
    if (studentId) query = query.eq("student_id", studentId);
    return query.limit(50000);
  };
  const first = await run("started_at, ended_at, allowed_seconds, status");
  let data = first.data;
  // Before the 0015 SQL is run the allowed_seconds column doesn't exist yet.
  if (first.error?.message.includes("allowed_seconds")) data = (await run("started_at, ended_at, status")).data;
  const now = new Date();
  return ((data as unknown as SessionTimes[] | null) ?? []).reduce((sum, s) => sum + sessionSeconds(s, now), 0);
}

export async function activeCallCount(admin: SupabaseClient) {
  const { count } = await admin
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("status", "active")
    .gte("started_at", new Date(Date.now() - 75 * 60 * 1000).toISOString());
  return count ?? 0;
}

export const startOfMonth = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
export const daysAgo = (n: number, now = new Date()) => new Date(now.getTime() - n * 24 * HOUR);
export const startOfDayUK = (now = new Date()) => {
  // UK midnight: close enough to use UTC midnight in winter, an hour off in summer.
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

export type Allowance =
  | { ok: true; seconds: number; weeklyLeftMinutes: number }
  | { ok: false; message: string };

// How long a paid student's next call may run, given what they've used.
export async function paidCallAllowance(admin: SupabaseClient, studentId: string, tier: Tier, limits: UsageLimits): Promise<Allowance> {
  const t = limits.tiers[tier];
  const [week, day] = await Promise.all([
    secondsUsedSince(admin, studentId, daysAgo(7)),
    t.dailyMinutes ? secondsUsedSince(admin, studentId, startOfDayUK()) : Promise.resolve(0),
  ]);
  const weekLeft = t.weeklyMinutes * 60 - week;
  const dayLeft = t.dailyMinutes ? t.dailyMinutes * 60 - day : Infinity;
  const seconds = Math.floor(Math.min(t.maxCallMinutes * 60, weekLeft, dayLeft));
  if (seconds < MIN_START_SECONDS) {
    const message =
      dayLeft < MIN_START_SECONDS && weekLeft >= MIN_START_SECONDS
        ? `You've used today's ${t.dailyMinutes} minutes with Novus. Come back tomorrow, or try a quick quiz or your flashcards now.`
        : `You've used your ${t.weeklyMinutes} minutes with Novus for this week. Time frees up as last week's calls drop off, or upgrade for more.`;
    return { ok: false, message };
  }
  return { ok: true, seconds, weeklyLeftMinutes: Math.floor(weekLeft / 60) };
}

export { MIN_START_SECONDS };
