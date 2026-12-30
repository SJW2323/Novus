import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSubscriptions, isComped } from "@/lib/admin-data";
import { TIERS } from "@/lib/stripe";
import { activeCallCount, getUsageLimits, sessionSeconds, startOfMonth } from "@/lib/usage";
import { AdminUsageForm } from "@/components/admin-usage-form";
import { PageHeader, Panel, StatCard, gbpFormat } from "@/components/admin-ui";

export default async function AdminUsagePage() {
  const db = createAdminClient();
  const monthStart = startOfMonth();
  const [limits, live, subs, sessionsResult, { data: profiles }] = await Promise.all([
    getUsageLimits(db),
    activeCallCount(db),
    getSubscriptions(),
    db.from("sessions").select("*").gte("started_at", monthStart.toISOString()).neq("status", "error").limit(50000),
    db.from("profiles").select("id, full_name"),
  ]);
  type Row = { student_id: string; started_at: string; ended_at: string | null; status: string; allowed_seconds?: number | null };
  const rows = (sessionsResult.data as Row[] | null) ?? [];
  const now = new Date();

  const byStudent = new Map<string, number>();
  let totalSeconds = 0;
  for (const r of rows) {
    const secs = sessionSeconds({ ...r, allowed_seconds: r.allowed_seconds ?? null }, now);
    totalSeconds += secs;
    byStudent.set(r.student_id, (byStudent.get(r.student_id) ?? 0) + secs);
  }
  const minutes = Math.round(totalSeconds / 60);
  const pct = limits.monthlyMinuteBudget ? Math.min(100, (minutes / limits.monthlyMinuteBudget) * 100) : 0;
  const daysSoFar = Math.max(1, (now.getTime() - monthStart.getTime()) / 86400000);
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const projected = Math.round((minutes / daysSoFar) * daysInMonth);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const subBy = new Map(subs.map((s) => [s.student_id, s]));
  const top = [...byStudent.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <PageHeader title="Usage & limits" subtitle="Every call minute costs money. These limits stop any plan, or the whole site, from running up a bill." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Call minutes this month" value={minutes.toLocaleString()} hint={`of ${limits.monthlyMinuteBudget.toLocaleString()} budget`} />
        <StatCard label="Estimated call cost this month" value={gbpFormat(minutes * limits.costPerMinuteGBP)} hint={`at £${limits.costPerMinuteGBP.toFixed(2)} a minute`} />
        <StatCard label="On track for, this month" value={`${projected.toLocaleString()} min`} hint={projected > limits.monthlyMinuteBudget ? "Over budget: calls will pause" : "Within budget"} />
        <StatCard label="Calls live now" value={String(live)} hint={`of ${limits.maxConcurrentCalls} allowed at once`} />
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-label={`${Math.round(pct)}% of this month's call budget used`}>
        <div className={`h-full rounded-full ${pct >= 80 ? "bg-amber-400" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Limits" className="lg:col-span-3">
          <AdminUsageForm initial={limits} />
        </Panel>
        <Panel title="Most minutes this month" className="lg:col-span-2">
          {top.length === 0 ? (
            <p className="text-sm text-muted-foreground">No calls yet this month.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {top.map(([id, secs]) => {
                const sub = subBy.get(id);
                const cost = (secs / 60) * limits.costPerMinuteGBP;
                const price = sub?.tier && !isComped(sub) ? TIERS[sub.tier].monthlyPrice : 0;
                return (
                  <li key={id} className="flex items-start justify-between gap-3">
                    <Link href={`/admin/customers/${id}`} className="hover:text-primary">
                      {names.get(id) || "(no name)"}
                      <span className="block text-xs text-muted-foreground">{sub?.tier ? `${TIERS[sub.tier].label}${isComped(sub) ? " (free)" : ""}` : "Trial or bonus"}</span>
                    </Link>
                    <span className={`text-right tabular-nums ${cost > price ? "text-rose-400" : "text-muted-foreground"}`}>
                      {Math.round(secs / 60)} min
                      <span className="block text-xs">{gbpFormat(cost)} cost</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
