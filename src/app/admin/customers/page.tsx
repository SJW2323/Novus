import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmails, getSubscriptions, isComped } from "@/lib/admin-data";
import { TIERS } from "@/lib/stripe";
import { Button } from "@/components/ui/button";
import { PageHeader, StatusBadge, shortDate, timeAgo } from "@/components/admin-ui";
import { cn } from "@/lib/utils";

const FILTERS = [
  { key: "", label: "All" },
  { key: "paying", label: "Paying" },
  { key: "trial", label: "Trial" },
  { key: "past_due", label: "Payment due" },
  { key: "cancelled", label: "Cancelled" },
  { key: "free", label: "No plan" },
] as const;
const PAGE_SIZE = 50;

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; board?: string; page?: string }>;
}) {
  const { q = "", filter = "", board = "", page = "1" } = await searchParams;
  const db = createAdminClient();

  const [{ data: profiles }, subs, emails, { data: sessions }] = await Promise.all([
    db.from("profiles").select("id, full_name, exam_board, year_group, is_admin, created_at").order("created_at", { ascending: false }),
    getSubscriptions(),
    getEmails(),
    db.from("sessions").select("student_id, started_at").neq("status", "error"),
  ]);

  const subBy = new Map(subs.map((s) => [s.student_id, s]));
  const callStats = new Map<string, { count: number; last: string }>();
  for (const s of sessions ?? []) {
    const c = callStats.get(s.student_id) ?? { count: 0, last: s.started_at };
    c.count++;
    if (s.started_at > c.last) c.last = s.started_at;
    callStats.set(s.student_id, c);
  }

  const query = q.trim().toLowerCase();
  const rows = (profiles ?? []).filter((p) => {
    const sub = subBy.get(p.id);
    const status = sub?.status;
    if (query && !`${p.full_name ?? ""} ${emails.get(p.id) ?? ""}`.toLowerCase().includes(query)) return false;
    if (board && p.exam_board !== board) return false;
    if (filter === "paying" && !(sub && !isComped(sub) && (status === "active" || status === "past_due"))) return false;
    if (filter === "trial" && status !== "trialing") return false;
    if (filter === "past_due" && status !== "past_due") return false;
    if (filter === "cancelled" && status !== "canceled") return false;
    if (filter === "free" && sub && status !== "canceled" && status !== "incomplete") return false;
    return true;
  });

  const pageNum = Math.max(1, Number(page) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((pageNum - 1) * PAGE_SIZE, pageNum * PAGE_SIZE);
  const link = (next: Record<string, string>) => {
    const sp = new URLSearchParams({ q, filter, board, ...next });
    for (const [k, v] of [...sp.entries()]) if (!v || (k === "page" && v === "1")) sp.delete(k);
    return `/admin/customers${sp.size ? `?${sp}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-8">
      <PageHeader title="Customers" subtitle={`${(profiles ?? []).length} accounts`} />

      <div className="rounded-2xl border border-border/70 bg-card">
        <div className="flex flex-wrap gap-1 border-b border-border/60 px-3 pt-3">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={link({ filter: f.key, page: "1" })}
              className={cn(
                "rounded-t-lg border-b-2 px-3 pb-2 text-sm",
                filter === f.key ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap gap-2 p-3">
          <input type="hidden" name="filter" value={filter} />
          <input name="q" defaultValue={q} placeholder="Search by name or email" className="h-9 min-w-48 flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
          <select name="board" defaultValue={board} className="h-9 rounded-lg border border-border bg-background px-2 text-sm">
            <option value="">All boards</option>
            <option value="AQA">AQA</option>
            <option value="WJEC">WJEC</option>
          </select>
          <Button type="submit" size="sm" variant="outline" className="h-9">Search</Button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y border-border/60 bg-secondary/30 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Plan</th>
                <th className="hidden px-4 py-2 font-medium md:table-cell">Board</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">Calls</th>
                <th className="hidden px-4 py-2 font-medium md:table-cell">Last call</th>
                <th className="hidden px-4 py-2 font-medium lg:table-cell">Joined</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">No customers match.</td>
                </tr>
              )}
              {shown.map((p) => {
                const sub = subBy.get(p.id);
                const calls = callStats.get(p.id);
                return (
                  <tr key={p.id} className="border-b border-border/50 last:border-0 hover:bg-secondary/20">
                    <td className="px-4 py-2.5">
                      <Link href={`/admin/customers/${p.id}`} className="font-medium hover:text-primary">
                        {p.full_name || "(no name)"}
                      </Link>
                      {p.is_admin && <span className="ml-2 rounded-full bg-primary/20 px-1.5 text-[10px] text-primary">admin</span>}
                      <span className="block text-xs text-muted-foreground">{emails.get(p.id) ?? ""}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={sub?.status} />
                        {sub?.tier && sub.status !== "canceled" && (
                          <span className="text-xs text-muted-foreground">
                            {TIERS[sub.tier].label}
                            {isComped(sub) ? " (free)" : ""}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="hidden px-4 py-2.5 text-muted-foreground md:table-cell">{p.exam_board ?? "—"}</td>
                    <td className="hidden px-4 py-2.5 tabular-nums sm:table-cell">{calls?.count ?? 0}</td>
                    <td className="hidden px-4 py-2.5 text-muted-foreground md:table-cell">{calls ? timeAgo(calls.last) : "—"}</td>
                    <td className="hidden px-4 py-2.5 text-muted-foreground lg:table-cell">{shortDate(p.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-border/60 px-4 py-3 text-sm">
            <span className="text-muted-foreground">Page {pageNum} of {pages}</span>
            <div className="flex gap-2">
              {pageNum > 1 && <Button size="sm" variant="outline" render={<Link href={link({ page: String(pageNum - 1) })} />}>Previous</Button>}
              {pageNum < pages && <Button size="sm" variant="outline" render={<Link href={link({ page: String(pageNum + 1) })} />}>Next</Button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
