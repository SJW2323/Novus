import { createAdminClient } from "@/lib/supabase/admin";
import { getSubscriptions, isComped } from "@/lib/admin-data";
import { gbp, getPaidInvoices } from "@/lib/admin-stripe";
import { TIERS, type Tier } from "@/lib/stripe";
import { extractTopicName } from "@/lib/utils";
import { BarChart, PageHeader, Panel, StatCard, minutesBetween } from "@/components/admin-ui";

const DAY = 24 * 60 * 60 * 1000;

export default async function AdminAnalyticsPage() {
  const db = createAdminClient();
  const now = new Date();
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const since90 = new Date(now.getTime() - 90 * DAY);

  const [invoices, subs, { data: profiles }, { data: sessions }, { data: mastery }, { data: attempts }] = await Promise.all([
    getPaidInvoices(sixMonthsAgo),
    getSubscriptions(),
    db.from("profiles").select("id, exam_board, trial_used, created_at"),
    db.from("sessions").select("student_id, status, started_at, ended_at").gte("started_at", since90.toISOString()),
    db.from("student_topic_mastery").select("mastery_level, syllabus_topics(topic_name, exam_board)"),
    db.from("quiz_attempts").select("score, total").gte("created_at", since90.toISOString()),
  ]);

  // Revenue by month.
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(sixMonthsAgo.getUTCFullYear(), sixMonthsAgo.getUTCMonth() + i, 1));
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-GB", { month: "short" }) };
  });
  const revenueByMonth = new Map<string, number>();
  for (const i of invoices ?? []) {
    const k = i.created.toISOString().slice(0, 7);
    revenueByMonth.set(k, (revenueByMonth.get(k) ?? 0) + i.amount);
  }

  // Sign-ups and calls per day over 90 days, grouped by week for readability.
  const weeks = Array.from({ length: 13 }, (_, i) => {
    const start = new Date(now.getTime() - (13 - i) * 7 * DAY);
    return { start, label: start.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) };
  });
  const weekOf = (d: string) => {
    const t = new Date(d).getTime();
    return weeks.findLastIndex((w) => t >= w.start.getTime());
  };
  const signupWeeks = weeks.map(() => 0);
  for (const p of profiles ?? []) {
    const w = weekOf(p.created_at);
    if (w >= 0) signupWeeks[w]++;
  }
  const calls = (sessions ?? []).filter((s) => s.status !== "error");
  const callWeeks = weeks.map(() => 0);
  for (const s of calls) {
    const w = weekOf(s.started_at);
    if (w >= 0) callWeeks[w]++;
  }

  // Funnel and retention.
  const totalAccounts = profiles?.length ?? 0;
  const triedCall = (profiles ?? []).filter((p) => p.trial_used).length;
  const everPaid = subs.filter((s) => !isComped(s) && s.status !== "incomplete").length;
  const payingNow = subs.filter((s) => !isComped(s) && (s.status === "active" || s.status === "past_due")).length;
  const cancelled90 = subs.filter((s) => s.status === "canceled" && !isComped(s) && new Date(s.updated_at) >= since90).length;
  const ended = calls.filter((s) => s.ended_at);
  const avgCall = ended.length ? Math.round(ended.reduce((m, s) => m + minutesBetween(s.started_at, s.ended_at), 0) / ended.length) : 0;
  const quizAvg = attempts?.length ? Math.round((attempts.reduce((s, a) => s + a.score / Math.max(1, a.total), 0) / attempts.length) * 100) : null;
  const errorCalls = (sessions ?? []).filter((s) => s.status === "error").length;

  // Hardest topics: lowest average mastery across students (at least 2 students).
  const byTopic = new Map<string, { sum: number; n: number }>();
  for (const m of mastery ?? []) {
    const name = extractTopicName(m.syllabus_topics as { topic_name: string } | { topic_name: string }[] | null);
    const t = byTopic.get(name) ?? { sum: 0, n: 0 };
    t.sum += Number(m.mastery_level ?? 0);
    t.n++;
    byTopic.set(name, t);
  }
  const hardest = [...byTopic.entries()]
    .filter(([, t]) => t.n >= 2)
    .map(([name, t]) => ({ name, avg: Math.round((t.sum / t.n) * 100), n: t.n }))
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 8);

  const tiers = (["bronze", "silver", "gold"] as Tier[]).map((t) => ({
    tier: t,
    count: subs.filter((s) => s.tier === t && !isComped(s) && (s.status === "active" || s.status === "past_due")).length,
  }));
  const boards = ["AQA", "WJEC"].map((b) => ({ board: b, count: (profiles ?? []).filter((p) => p.exam_board === b).length }));
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <PageHeader title="Analytics" subtitle="How Novus is doing over the last few months." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sign-up → tried a call" value={pct(triedCall, totalAccounts)} hint={`${triedCall} of ${totalAccounts}`} />
        <StatCard label="Tried a call → paid" value={pct(everPaid, triedCall)} hint={`${everPaid} ever paid`} />
        <StatCard label="Cancelled, 90 days" value={String(cancelled90)} hint={`${payingNow} paying now`} />
        <StatCard label="Average call" value={`${avgCall} min`} hint={`${calls.length} calls in 90 days`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Revenue by month">
          {invoices ? (
            <BarChart data={months.map((m) => ({ label: m.label, value: revenueByMonth.get(m.key) ?? 0 }))} format={(n) => gbp(n)} />
          ) : (
            <p className="text-sm text-muted-foreground">Connect Stripe to see revenue.</p>
          )}
        </Panel>
        <Panel title="Paying subscribers by plan">
          <ul className="space-y-4 text-sm">
            {tiers.map(({ tier, count }) => {
              const max = Math.max(1, ...tiers.map((t) => t.count));
              return (
                <li key={tier}>
                  <div className="flex justify-between">
                    <span>{TIERS[tier].label} · £{TIERS[tier].monthlyPrice}/month</span>
                    <span className="text-muted-foreground">{count} · {gbp(count * TIERS[tier].monthlyPrice)}/month</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(count / max) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 text-xs text-muted-foreground">
            Exam boards: {boards.map((b) => `${b.board} ${b.count}`).join(" · ")}
          </p>
        </Panel>
        <Panel title="Sign-ups per week">
          <BarChart data={weeks.map((w, i) => ({ label: w.label, value: signupWeeks[i] }))} color="#38bdf8" />
        </Panel>
        <Panel title="Tutor calls per week">
          <BarChart data={weeks.map((w, i) => ({ label: w.label, value: callWeeks[i] }))} color="#a78bfa" />
          {errorCalls > 0 && <p className="mt-3 text-xs text-amber-300">{errorCalls} call{errorCalls === 1 ? "" : "s"} failed to start in 90 days. See the error log.</p>}
        </Panel>
      </div>

      <Panel title="Topics students find hardest">
        {hardest.length === 0 ? (
          <p className="text-sm text-muted-foreground">Appears once a few students have covered the same topics.</p>
        ) : (
          <>
            <ul className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              {hardest.map((t) => (
                <li key={t.name}>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">{t.name}</span>
                    <span className="text-muted-foreground">{t.avg}% · {t.n} students</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-rose-400" style={{ width: `${t.avg}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">
              Average quiz score: {quizAvg === null ? "—" : `${quizAvg}%`}. These make good topics for social posts and free library pages.
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}
