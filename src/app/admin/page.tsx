import Link from "next/link";
import { AlertTriangle, CreditCard, PhoneCall, UserPlus, XCircle } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { gbp, getPaidInvoices } from "@/lib/admin-stripe";
import { getSubscriptions, isComped, monthlyRecurringRevenue } from "@/lib/admin-data";
import { TIERS } from "@/lib/stripe";
import { BarChart, PageHeader, Panel, StatCard, dayKey, lastDays, minutesBetween, pctChange, timeAgo } from "@/components/admin-ui";

const DAY = 24 * 60 * 60 * 1000;

export default async function AdminHomePage() {
  const db = createAdminClient();
  const now = new Date();
  const since60 = new Date(now.getTime() - 60 * DAY);
  const since30 = new Date(now.getTime() - 30 * DAY);
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [invoices, subs, { data: profiles }, { data: sessions }, { data: errors }] = await Promise.all([
    getPaidInvoices(since60),
    getSubscriptions(),
    db.from("profiles").select("id, full_name, created_at").gte("created_at", since60.toISOString()).order("created_at", { ascending: false }),
    db.from("sessions").select("id, student_id, status, started_at, ended_at").gte("started_at", since60.toISOString()).order("started_at", { ascending: false }),
    db.from("error_events").select("id, area, message, created_at").eq("resolved", false).order("created_at", { ascending: false }).limit(5),
  ]);

  // Names for the activity feed.
  const ids = new Set<string>([...(sessions ?? []).map((s) => s.student_id), ...subs.map((s) => s.student_id)]);
  const { data: people } = ids.size
    ? await db.from("profiles").select("id, full_name").in("id", [...ids])
    : { data: [] as { id: string; full_name: string | null }[] };
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.full_name ?? "A student"]));
  for (const p of profiles ?? []) nameOf.set(p.id, p.full_name ?? "A student");
  const studentByCustomer = new Map(subs.map((s) => [s.stripe_customer_id, s.student_id]));

  const inRange = (d: Date | string, from: Date, to = now) => {
    const t = new Date(d).getTime();
    return t >= from.getTime() && t <= to.getTime();
  };
  const sumPaid = (from: Date, to = now) => (invoices ?? []).filter((i) => inRange(i.created, from, to)).reduce((s, i) => s + i.amount, 0);

  const revenue30 = sumPaid(since30);
  const revenuePrev30 = sumPaid(since60, since30);
  const signups = profiles ?? [];
  const signups30 = signups.filter((p) => inRange(p.created_at, since30)).length;
  const signupsPrev30 = signups.filter((p) => inRange(p.created_at, since60, since30)).length;
  const calls = (sessions ?? []).filter((s) => s.status !== "error");
  const calls30 = calls.filter((s) => inRange(s.started_at, since30));
  const callsPrev30 = calls.filter((s) => inRange(s.started_at, since60, since30)).length;
  const minutes30 = calls30.reduce((m, s) => m + minutesBetween(s.started_at, s.ended_at), 0);

  const paying = subs.filter((s) => !isComped(s) && s.tier && (s.status === "active" || s.status === "past_due"));
  const trialing = subs.filter((s) => s.status === "trialing").length;
  const pastDue = subs.filter((s) => s.status === "past_due");
  const mrr = monthlyRecurringRevenue(subs);

  const days = lastDays(30, now);
  const revenueByDay = new Map<string, number>();
  for (const i of invoices ?? []) revenueByDay.set(dayKey(i.created), (revenueByDay.get(dayKey(i.created)) ?? 0) + i.amount);
  const signupsByDay = new Map<string, number>();
  for (const p of signups) signupsByDay.set(dayKey(new Date(p.created_at)), (signupsByDay.get(dayKey(new Date(p.created_at))) ?? 0) + 1);

  // Activity feed: the latest things that happened, newest first.
  type Item = { at: Date; icon: React.ReactNode; text: React.ReactNode; href?: string };
  const feed: Item[] = [
    ...signups.slice(0, 15).map((p) => ({
      at: new Date(p.created_at),
      icon: <UserPlus className="size-4 text-sky-400" />,
      text: <><b>{p.full_name ?? "Someone"}</b> signed up</>,
      href: `/admin/customers/${p.id}`,
    })),
    ...calls.slice(0, 15).map((s) => ({
      at: new Date(s.started_at),
      icon: <PhoneCall className="size-4 text-violet-400" />,
      text: (
        <>
          <b>{nameOf.get(s.student_id) ?? "A student"}</b>{" "}
          {s.status === "active" ? "is on a call now" : `had a ${minutesBetween(s.started_at, s.ended_at)}-minute call`}
        </>
      ),
      href: `/admin/customers/${s.student_id}`,
    })),
    ...(invoices ?? []).slice(0, 15).map((i) => {
      const studentId = i.customerId ? studentByCustomer.get(i.customerId) : undefined;
      return {
        at: i.created,
        icon: <CreditCard className="size-4 text-emerald-400" />,
        text: <><b>{(studentId && nameOf.get(studentId)) || i.name || i.email || "A customer"}</b> paid {gbp(i.amount, 2)}</>,
        href: studentId ? `/admin/customers/${studentId}` : undefined,
      };
    }),
    ...subs
      .filter((s) => s.status === "canceled" && inRange(s.updated_at, since30))
      .map((s) => ({
        at: new Date(s.updated_at),
        icon: <XCircle className="size-4 text-rose-400" />,
        text: <><b>{nameOf.get(s.student_id) ?? "A student"}</b> cancelled {s.tier ? TIERS[s.tier].label : "their plan"}</>,
        href: `/admin/customers/${s.student_id}`,
      })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 14);


  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <PageHeader
        title="Home"
        subtitle={now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" })}
      />

      {(pastDue.length > 0 || (errors ?? []).length > 0 || invoices === null) && (
        <div className="space-y-2">
          {invoices === null && (
            <Notice>Stripe isn&rsquo;t connected here, so revenue figures are missing. Check STRIPE_SECRET_KEY in Vercel.</Notice>
          )}
          {pastDue.length > 0 && (
            <Notice href="/admin/subscriptions?status=past_due">
              {pastDue.length} subscriber{pastDue.length === 1 ? "'s" : "s'"} last payment failed. Stripe will retry automatically.
            </Notice>
          )}
          {(errors ?? []).length > 0 && (
            <Notice href="/admin/errors">There are new problems in the error log.</Notice>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Revenue, last 30 days" value={invoices ? gbp(revenue30) : "—"} change={invoices ? pctChange(revenue30, revenuePrev30) : undefined} hint="vs previous 30" />
        <StatCard label="Monthly recurring revenue" value={gbp(mrr)} hint={`${paying.length} paying${trialing ? ` · ${trialing} on trial` : ""}`} href="/admin/subscriptions" />
        <StatCard label="New sign-ups, 30 days" value={String(signups30)} change={pctChange(signups30, signupsPrev30)} hint="vs previous 30" href="/admin/customers" />
        <StatCard label="Tutor calls, 30 days" value={String(calls30.length)} change={pctChange(calls30.length, callsPrev30)} hint={`${minutes30.toLocaleString()} minutes`} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Revenue today" value={invoices ? gbp(sumPaid(startOfToday), 2) : "—"} />
        <StatCard label="Revenue this month" value={invoices ? gbp(sumPaid(startOfMonth)) : "—"} />
        <StatCard label="Sign-ups today" value={String(signups.filter((p) => inRange(p.created_at, startOfToday)).length)} />
        <StatCard label="On a call right now" value={String(calls.filter((s) => s.status === "active" && inRange(s.started_at, new Date(now.getTime() - 2 * 60 * 60 * 1000))).length)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Panel title="Revenue, last 30 days" action={<Link href="/admin/analytics" className="text-xs text-primary">Analytics</Link>}>
            {invoices ? (
              <BarChart data={days.map((d) => ({ label: d.label, value: revenueByDay.get(d.key) ?? 0 }))} format={(n) => gbp(n, 2)} />
            ) : (
              <p className="text-sm text-muted-foreground">Connect Stripe to see revenue.</p>
            )}
          </Panel>
          <Panel title="Sign-ups, last 30 days">
            <BarChart data={days.map((d) => ({ label: d.label, value: signupsByDay.get(d.key) ?? 0 }))} color="#38bdf8" />
          </Panel>
        </div>

        <Panel title="Latest activity" className="lg:col-span-2">
          {feed.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet. Sign-ups, calls and payments will appear here.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {feed.map((item, i) => {
                const row = (
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5">{item.icon}</span>
                    <span className="flex-1 [&_b]:font-medium">{item.text}</span>
                    <span className="text-xs whitespace-nowrap text-muted-foreground">{timeAgo(item.at, now)}</span>
                  </div>
                );
                return <li key={i}>{item.href ? <Link href={item.href} className="block rounded-lg hover:bg-secondary/40">{row}</Link> : row}</li>;
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Notice({ children, href }: { children: React.ReactNode; href?: string }) {
  const body = (
    <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
      <AlertTriangle className="size-4 shrink-0" />
      <span className="flex-1">{children}</span>
      {href && <span className="text-xs underline">View</span>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
