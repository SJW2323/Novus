import Stripe from "stripe";

let client: Stripe | null = null;

// Created on first use rather than when the file loads: the build imports
// this module too, and must not fail just because the Stripe key isn't set
// in that environment. A missing key then only breaks payments, clearly.
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not set. Add it in your hosting environment variables.");
  }
  client ??= new Stripe(key);
  return client;
}

export type Tier = "bronze" | "silver" | "gold";

// Plans are billed monthly, but the session allowance is per rolling week so
// a student can't burn a month of calls in the first few days.
export const SESSION_LIMIT_WINDOW_DAYS = 7;

// Stripe statuses that should still give a student access to their plan.
export const ACCESS_STATUSES = new Set(["active", "trialing"]);

export function hasActivePlan(
  subscription: { status?: string | null; tier?: string | null } | null | undefined,
): subscription is { status: string; tier: Tier } {
  return !!subscription?.tier && ACCESS_STATUSES.has(subscription.status ?? "");
}

export function sessionWindowStart(now = new Date()) {
  return new Date(now.getTime() - SESSION_LIMIT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export const TIERS: Record<
  Tier,
  { label: string; priceId: string; monthlyPrice: number; sessionsPerWeek: number | null }
> = {
  bronze: {
    label: "Bronze",
    priceId: process.env.STRIPE_PRICE_BRONZE!,
    monthlyPrice: 20,
    sessionsPerWeek: 1,
  },
  silver: {
    label: "Silver",
    priceId: process.env.STRIPE_PRICE_SILVER!,
    monthlyPrice: 40,
    sessionsPerWeek: 3,
  },
  gold: {
    label: "Gold",
    priceId: process.env.STRIPE_PRICE_GOLD!,
    monthlyPrice: 60,
    sessionsPerWeek: null,
  },
};

export function tierFromPriceId(priceId: string): Tier | null {
  const entry = (Object.entries(TIERS) as [Tier, (typeof TIERS)[Tier]][]).find(
    ([, config]) => config.priceId === priceId,
  );
  return entry ? entry[0] : null;
}
