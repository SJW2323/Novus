import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { ResolveButton } from "@/components/admin-error-actions";
import { PageHeader, Panel, timeAgo } from "@/components/admin-ui";
import { cn } from "@/lib/utils";

// Plain-English names for where a problem came from.
const AREAS: Record<string, string> = {
  payments: "Payments",
  "billing/webhook": "Stripe sync",
  "session/start": "Starting a call",
  "tutor/turn": "Tutor replies",
  "tutor/slide": "Whiteboard",
  finalizeSession: "After-call summary",
  "quizzes/generate": "Quizzes",
  "past-papers/generate": "Past papers",
};

export default async function AdminErrorsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const showAll = show === "all";
  const db = createAdminClient();
  let query = db.from("error_events").select("id, created_at, area, message, detail, student_id, resolved").order("created_at", { ascending: false }).limit(200);
  if (!showAll) query = query.eq("resolved", false);
  const { data: events, error } = await query;

  const ids = [...new Set((events ?? []).map((e) => e.student_id).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await db.from("profiles").select("id, full_name").in("id", ids) : { data: [] as { id: string; full_name: string | null }[] };
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-8">
      <PageHeader
        title="Error log"
        subtitle="Things that went wrong on the site, newest first. Most fix themselves; this is so you know."
        action={!showAll && (events ?? []).length > 0 ? <ResolveButton all /> : undefined}
      />
      <div className="flex gap-4 text-sm">
        <Link href="/admin/errors" className={cn(!showAll ? "font-medium" : "text-muted-foreground")}>Needs a look</Link>
        <Link href="/admin/errors?show=all" className={cn(showAll ? "font-medium" : "text-muted-foreground")}>Everything</Link>
      </div>
      <Panel>
        {error ? (
          <p className="text-sm text-muted-foreground">The error log isn&rsquo;t set up yet. Run the 0014 SQL in Supabase.</p>
        ) : !events?.length ? (
          <p className="text-sm text-muted-foreground">Nothing to look at. All good.</p>
        ) : (
          <ul className="-my-2 divide-y divide-border/60">
            {events.map((e) => (
              <li key={e.id} className={cn("flex flex-wrap items-start gap-3 py-3", e.resolved && "opacity-50")}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="mr-2 rounded-full bg-secondary px-2 py-0.5 text-xs">{AREAS[e.area] ?? e.area}</span>
                    {e.message}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {timeAgo(e.created_at)}
                    {e.student_id && (
                      <>
                        {" · "}
                        <Link href={`/admin/customers/${e.student_id}`} className="hover:text-foreground">
                          {names.get(e.student_id) || "a student"}
                        </Link>
                      </>
                    )}
                  </p>
                  {e.detail && (
                    <details className="mt-1 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">Technical detail</summary>
                      <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-secondary/40 p-2 whitespace-pre-wrap">{JSON.stringify(e.detail, null, 2)}</pre>
                    </details>
                  )}
                </div>
                {!e.resolved && <ResolveButton id={e.id} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
