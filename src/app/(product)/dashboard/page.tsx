import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getAllResources } from "@/lib/resources";
import { createClient } from "@/lib/supabase/server";
import { extractTopicName } from "@/lib/utils";
import { TIERS, hasActivePlan } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { daysAgo, getUsageLimits, secondsUsedSince } from "@/lib/usage";
import { ReferralCard } from "@/components/referral-card";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [{ data: profile }, { data: mastery }, { data: sessions }, { data: subscription }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, exam_board, bonus_sessions, trial_used")
        .eq("id", user.id)
        .single(),
      supabase
        .from("student_topic_mastery")
        .select("mastery_level, times_covered, last_reviewed_at, syllabus_topics(topic_name)")
        .eq("student_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(8),
      supabase
        .from("sessions")
        .select("id, status, started_at, ended_at")
        .eq("student_id", user.id)
        .order("started_at", { ascending: false })
        .limit(5),
      supabase
        .from("subscriptions")
        .select("tier, status")
        .eq("student_id", user.id)
        .maybeSingle(),
    ]);

  // Link each tracked topic to its page in the revision library.
  const notesByTopic: Record<string, string> = {};
  if (profile?.exam_board && mastery) {
    const library = await getAllResources();
    for (const row of mastery) {
      const name = extractTopicName(row.syllabus_topics);
      const page = library.find(
        (r) => r.category === "topic" && r.board === profile.exam_board && r.topic?.toLowerCase() === name.toLowerCase(),
      );
      if (page) notesByTopic[name] = page.slug;
    }
  }

  const firstName = profile?.full_name?.split(" ")[0] ?? "there";

  const isActive = hasActivePlan(subscription);
  const tierConfig = isActive ? TIERS[subscription.tier] : null;

  // Call minutes used in the last 7 days, against the plan's weekly allowance.
  let minutesUsed = 0;
  let weeklyMinutes = 0;
  if (isActive) {
    const [limits, seconds] = await Promise.all([
      getUsageLimits(createAdminClient()),
      secondsUsedSince(supabase, user.id, daysAgo(7)),
    ]);
    weeklyMinutes = limits.tiers[subscription.tier].weeklyMinutes;
    minutesUsed = Math.min(weeklyMinutes, Math.round(seconds / 60));
  }

  // "Today's revision": cards due for review and the quiz from the latest call.
  let dueCards = 0;
  let latestQuiz: { id: string; topic_name: string | null; attempted: boolean } | null = null;
  if (isActive) {
    const [{ count: due }, { data: quiz }] = await Promise.all([
      subscription.tier === "bronze"
        ? Promise.resolve({ count: 0 })
        : supabase
            .from("flashcards")
            .select("id", { count: "exact", head: true })
            .eq("student_id", user.id)
            .lte("due_at", new Date().toISOString()),
      supabase
        .from("quizzes")
        .select("id, topic_name, quiz_attempts(id)")
        .eq("student_id", user.id)
        .eq("source", "session")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    dueCards = due ?? 0;
    if (quiz) {
      latestQuiz = {
        id: quiz.id,
        topic_name: quiz.topic_name,
        attempted: Array.isArray(quiz.quiz_attempts) && quiz.quiz_attempts.length > 0,
      };
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold">
            Hi {firstName}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {profile?.exam_board ?? "AQA"} Biology · ready when you are.
          </p>
        </div>
        <Button size="lg" render={<Link href="/tutor" />}>
          Start a session
        </Button>
      </div>

      {isActive && tierConfig ? (
        <p className="mt-6 text-sm text-muted-foreground">
          {tierConfig.label} plan ·{" "}
          {`${weeklyMinutes - minutesUsed} of ${weeklyMinutes} call minutes left this week`}
        </p>
      ) : profile?.trial_used ? (
        <p className="mt-6 text-sm text-muted-foreground">
          You&apos;ve used your free trial —{" "}
          <Link href="/pricing" className="font-medium text-foreground underline">
            choose a plan
          </Link>{" "}
          to keep talking to Novus.
        </p>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          You have a free 2-minute trial session ready to use — hit{" "}
          <span className="font-medium text-foreground">Start a session</span>{" "}
          to try Novus, no card required.
        </p>
      )}

      {isActive && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Card className="flex items-center justify-between gap-4 border-border/70 p-5">
            <div>
              <p className="text-sm text-muted-foreground">Quick quiz</p>
              <p className="mt-0.5 font-medium">
                {latestQuiz
                  ? latestQuiz.attempted
                    ? `Retry: ${latestQuiz.topic_name ?? "your last call"}`
                    : `New: ${latestQuiz.topic_name ?? "your last call"}`
                  : "Test yourself on any topic"}
              </p>
            </div>
            <Button
              size="sm"
              variant={latestQuiz && !latestQuiz.attempted ? "default" : "outline"}
              render={<Link href={latestQuiz && !latestQuiz.attempted ? `/quizzes/${latestQuiz.id}` : "/quizzes"} />}
            >
              {latestQuiz && !latestQuiz.attempted ? "Start" : "Quizzes"}
            </Button>
          </Card>
          <Card className="flex items-center justify-between gap-4 border-border/70 p-5">
            <div>
              <p className="text-sm text-muted-foreground">Flashcards</p>
              <p className="mt-0.5 font-medium">
                {subscription.tier === "bronze"
                  ? "On Silver and Gold plans"
                  : dueCards > 0
                    ? `${dueCards} card${dueCards === 1 ? "" : "s"} due today`
                    : "All caught up"}
              </p>
            </div>
            <Button
              size="sm"
              variant={dueCards > 0 ? "default" : "outline"}
              render={<Link href={subscription.tier === "bronze" ? "/pricing" : "/flashcards"} />}
            >
              {subscription.tier === "bronze" ? "Plans" : dueCards > 0 ? "Review" : "Open"}
            </Button>
          </Card>
        </div>
      )}

      <div className="mt-10 grid gap-8 md:grid-cols-2">
        <Card className="border-border/70 p-6">
          <h2 className="font-heading text-lg font-semibold">
            Topic mastery
          </h2>
          {mastery && mastery.length > 0 ? (
            <ul className="mt-4 space-y-4">
              {mastery.map((row, i) => {
                const topicName = extractTopicName(row.syllabus_topics);
                const level = Math.round((row.mastery_level ?? 0) * 100);
                return (
                  <li key={i}>
                    <div className="flex items-center justify-between text-sm">
                      {notesByTopic[topicName] ? (
                        <Link href={`/resources/${notesByTopic[topicName]}`} className="hover:text-primary hover:underline">
                          {topicName}
                        </Link>
                      ) : (
                        <span>{topicName}</span>
                      )}
                      <span className="text-muted-foreground">{level}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${level}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              No topics tracked yet — they&apos;ll show up here after your
              first session.
            </p>
          )}
        </Card>

        <Card className="border-border/70 p-6">
          <h2 className="font-heading text-lg font-semibold">
            Recent sessions
          </h2>
          {sessions && sessions.length > 0 ? (
            <ul className="mt-4 space-y-3 text-sm">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="flex items-center justify-between border-b border-border/50 pb-3 last:border-0 last:pb-0"
                >
                  <span>
                    {new Date(session.started_at).toLocaleDateString(
                      "en-GB",
                      { day: "numeric", month: "short", year: "numeric" },
                    )}
                  </span>
                  <span className="text-muted-foreground capitalize">
                    {session.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              You haven&apos;t had a session yet. Your first one is a click away.
            </p>
          )}
        </Card>
      </div>

      <ReferralCard
        referralCode={user.id.slice(0, 8)}
        bonusSessions={profile?.bonus_sessions ?? 0}
      />
    </div>
  );
}
