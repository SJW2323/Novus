import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmails, getSubscriptions, isComped, monthlyRecurringRevenue } from "@/lib/admin-data";
import { gbp, stripeDashboardUrl } from "@/lib/admin-stripe";
import { TIERS, type Tier } from "@/lib/stripe";
import { PageHeader, StatCard, StatusBadge, shortDate } from "@/components/admin-ui";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "", label: "All" },
  { key: "active", label: "Active" },
  { key: "trialing", label: "Trial" },
  { key: "past_due", label: "Payment due" },
  { key: "canceled", label: "Cancelled" },
];

export default async function AdminSubscriptionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const [subs, emails, { data: profiles }] = await Promise.all([
    getSubscriptions(),
    getEmails(),
    createAdminClient().from("profiles").select("id, full_name"),
  ]);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const rows = subs
    .filter((s) => s.status !== "incomplete" && (!status || s.status === status))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  const tierCount = (t: Tier) => subs.filter((s) => s.tier === t && !isComped(s) && (s.status === "active" || s.status === "past_due")).length;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-8">
      <PageHeader title="Subscriptions" subtitle="Every plan, paid or given free. Refunds and plan changes happen in Stripe." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Monthly recurring revenue" value={gbp(monthlyRecurringRevenue(subs))} />
        {(["bronze", "silver", "gold"] as Tier[]).map((t) => (
          <StatCard key={t} label={`${TIERS[t].label} (£${TIERS[t].monthlyPrice})`} value={String(tierCount(t))} hint="paying" />
        ))}
      </div>

      <div className="rounded-2xl border border-border/70 bg-card">
        <div className="flex flex-wrap gap-1 border-b border-border/60 px-3 pt-3">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.key ? `/admin/subscriptions?status=${t.key}` : "/admin/subscriptions"}
              className={cn("border-b-2 px-3 pb-2 text-sm", status === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border/60 bg-secondary/30 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Plan</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">Renews / ended</th>
                <th className="hidden px-4 py-2 font-medium md:table-cell">Started</th>
                <th className="px-4 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">No subscriptions here.</td></tr>
              )}
              {rows.map((s) => (
                <tr key={s.student_id} className="border-b border-border/50 last:border-0 hover:bg-secondary/20">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/customers/${s.student_id}`} className="font-medium hover:text-primary">{names.get(s.student_id) || "(no name)"}</Link>
                    <span className="block text-xs text-muted-foreground">{emails.get(s.student_id) ?? ""}</span>
                  </td>
                  <td className="px-4 py-2.5"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-2.5">
                    {s.tier ? TIERS[s.tier].label : "—"}
                    <span className="block text-xs text-muted-foreground">{isComped(s) ? "Given free" : s.tier ? `£${TIERS[s.tier].monthlyPrice}/month` : ""}</span>
                  </td>
                  <td className="hidden px-4 py-2.5 text-muted-foreground sm:table-cell">{s.current_period_end ? shortDate(s.current_period_end) : "—"}</td>
                  <td className="hidden px-4 py-2.5 text-muted-foreground md:table-cell">{shortDate(s.created_at)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {!isComped(s) && s.stripe_subscription_id && (
                      <a href={stripeDashboardUrl(`subscriptions/${s.stripe_subscription_id}`)} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">
                        Stripe ↗
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
