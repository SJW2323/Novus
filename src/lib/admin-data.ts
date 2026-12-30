import { createAdminClient } from "@/lib/supabase/admin";
import { TIERS, type Tier } from "@/lib/stripe";

export const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

export interface SubRow {
  student_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string | null;
  tier: Tier | null;
  status: string;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
}

// Subscriptions given free from the admin area aren't revenue.
export const isComped = (s: Pick<SubRow, "stripe_customer_id">) => s.stripe_customer_id === "admin_grant";

export function monthlyRecurringRevenue(subs: SubRow[]) {
  return subs
    .filter((s) => s.tier && !isComped(s) && (s.status === "active" || s.status === "past_due"))
    .reduce((sum, s) => sum + TIERS[s.tier!].monthlyPrice, 0);
}

export async function getSubscriptions() {
  const { data } = await createAdminClient()
    .from("subscriptions")
    .select("student_id, stripe_customer_id, stripe_subscription_id, tier, status, current_period_end, created_at, updated_at");
  return (data as SubRow[] | null) ?? [];
}

// Every user's email, from Supabase Auth (emails aren't stored on profiles).
export async function getEmails() {
  const admin = createAdminClient();
  const emails = new Map<string, string>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data) break;
    for (const u of data.users) if (u.email) emails.set(u.id, u.email);
    if (data.users.length < 1000) break;
  }
  return emails;
}
