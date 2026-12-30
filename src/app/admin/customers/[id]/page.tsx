import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isComped, type SubRow } from "@/lib/admin-data";
import { stripeDashboardUrl } from "@/lib/admin-stripe";
import { TIERS } from "@/lib/stripe";
import { extractTopicName } from "@/lib/utils";
import { AdminCustomerActions } from "@/components/admin-customer-actions";
import { Panel, StatusBadge, shortDate, timeAgo, minutesBetween } from "@/components/admin-ui";

export default async function AdminCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = createAdminClient();

  const [{ data: profile }, { data: subRow }, { data: authUser }, { data: sessions }, { data: attempts }, { data: mastery }, { count: flashcards }, { data: referrals }] =
    await Promise.all([
      db.from("profiles").select("full_name, exam_board, year_group, bonus_sessions, is_admin, trial_used, created_at, referral_code").eq("id", id).maybeSingle(),
      db.from("subscriptions").select("student_id, stripe_customer_id, stripe_subscription_id, tier, status, current_period_end, created_at, updated_at").eq("student_id", id).maybeSingle(),
      db.auth.admin.getUserById(id),
      db.from("sessions").select("id, status, started_at, ended_at, session_summaries(summary)").eq("student_id", id).order("started_at", { ascending: false }).limit(25),
      db.from("quiz_attempts").select("score, total, created_at, quizzes(topic_name, source)").eq("student_id", id).order("created_at", { ascending: false }).limit(10),
      db.from("student_topic_mastery").select("mastery_level, times_covered, syllabus_topics(topic_name)").eq("student_id", id).order("mastery_level", { ascending: true }),
      db.from("flashcards").select("id", { count: "exact", head: true }).eq("student_id", id),
      db.from("profiles").select("id, full_name").eq("referred_by", id),
    ]);

  if (!profile) notFound();
  const sub = subRow as SubRow | null;
  const email = authUser.user?.email;
  const calls = (sessions ?? []).filter((s) => s.status !== "error");
  const totalMinutes = calls.reduce((m, s) => m + minutesBetween(s.started_at, s.ended_at), 0);
  const avgQuiz = attempts?.length ? Math.round((attempts.reduce((s, a) => s + a.score / Math.max(1, a.total), 0) / attempts.length) * 100) : null;
  const realStripe = !!sub && !isComped(sub);
  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <Link href="/admin/customers" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Customers
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">{profile.full_name || "(no name)"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {email && <a href={`mailto:${email}`} className="hover:text-foreground">{email}</a>}
            {" · "}
            {profile.exam_board ?? "No board"}
            {profile.year_group ? ` · ${profile.year_group}` : ""} · joined {shortDate(profile.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={sub?.status} />
          {sub?.tier && <span className="text-sm">{TIERS[sub.tier].label}{isComped(sub) ? " (free)" : ` · £${TIERS[sub.tier].monthlyPrice}/month`}</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Mini label="Tutor calls" value={String(calls.length)} />
        <Mini label="Minutes with Novus" value={totalMinutes.toLocaleString()} />
        <Mini label="Average quiz score" value={avgQuiz === null ? "—" : `${avgQuiz}%`} />
        <Mini label="Flashcards" value={String(flashcards ?? 0)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Tutor calls">
            {calls.length === 0 ? (
              <p className="text-sm text-muted-foreground">No calls yet.</p>
            ) : (
              <ul className="space-y-4 text-sm">
                {calls.map((s) => {
                  const summary = one(s.session_summaries as { summary: string | null } | { summary: string | null }[] | null)?.summary;
                  return (
                    <li key={s.id} className="border-b border-border/50 pb-4 last:border-0 last:pb-0">
                      <div className="flex justify-between gap-3">
                        <span className="font-medium">{shortDate(s.started_at)}</span>
                        <span className="text-muted-foreground">
                          {s.status === "active" ? "In progress" : `${minutesBetween(s.started_at, s.ended_at)} min`}
                        </span>
                      </div>
                      {summary && <p className="mt-1 line-clamp-3 text-muted-foreground">{summary}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Recent quizzes">
            {!attempts?.length ? (
              <p className="text-sm text-muted-foreground">No quizzes taken yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {attempts.map((a, i) => {
                  const quiz = one(a.quizzes as { topic_name: string | null; source: string } | { topic_name: string | null; source: string }[] | null);
                  return (
                    <li key={i} className="flex justify-between gap-3">
                      <span>{quiz?.topic_name ?? (quiz?.source === "session" ? "From a tutor call" : "Quiz")}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {a.score}/{a.total} · {timeAgo(a.created_at)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Actions">
            <AdminCustomerActions
              studentId={id}
              bonusSessions={profile.bonus_sessions}
              trialUsed={profile.trial_used}
              isAdmin={profile.is_admin}
              hasStripeSubscription={realStripe}
              stripeUrl={realStripe ? stripeDashboardUrl(`customers/${sub!.stripe_customer_id}`) : null}
              compTier={sub && isComped(sub) ? sub.tier : null}
              compActive={!!sub && isComped(sub) && sub.status === "active"}
            />
          </Panel>

          <Panel title="Billing">
            <dl className="space-y-2 text-sm">
              <Row label="Status"><StatusBadge status={sub?.status} /></Row>
              <Row label="Plan">{sub?.tier ? TIERS[sub.tier].label : "—"}</Row>
              <Row label={sub?.status === "canceled" ? "Ended" : "Renews"}>{sub?.current_period_end ? shortDate(sub.current_period_end) : "—"}</Row>
              <Row label="Customer since">{sub ? shortDate(sub.created_at) : "—"}</Row>
            </dl>
          </Panel>

          <Panel title="Weakest topics">
            {!mastery?.length ? (
              <p className="text-sm text-muted-foreground">Nothing tracked yet.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {mastery.slice(0, 6).map((m, i) => {
                  const level = Math.round(Number(m.mastery_level ?? 0) * 100);
                  return (
                    <li key={i}>
                      <div className="flex justify-between gap-2">
                        <span className="truncate">{extractTopicName(m.syllabus_topics as { topic_name: string } | { topic_name: string }[] | null)}</span>
                        <span className="text-muted-foreground">{level}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${level}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Referrals">
            <p className="text-sm text-muted-foreground">
              Code <span className="font-mono text-foreground">{profile.referral_code ?? "—"}</span> · {referrals?.length ?? 0} friend
              {referrals?.length === 1 ? "" : "s"} signed up
            </p>
            {!!referrals?.length && (
              <ul className="mt-2 space-y-1 text-sm">
                {referrals.map((r) => (
                  <li key={r.id}>
                    <Link href={`/admin/customers/${r.id}`} className="hover:text-primary">{r.full_name || "(no name)"}</Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
