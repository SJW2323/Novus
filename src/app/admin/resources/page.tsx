import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, getAllResources } from "@/lib/resources";

export default async function AdminResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; board?: string }>;
}) {
  const { q = "", board = "" } = await searchParams;
  const query = q.trim().toLowerCase();
  const all = await getAllResources({ includeHidden: true });
  const rows = all.filter(
    (r) =>
      (!board || r.board === board) &&
      (!query || `${r.title} ${r.slug} ${r.topic ?? ""}`.toLowerCase().includes(query)),
  );
  const counts = {
    total: all.length,
    free: all.filter((r) => r.free).length,
    edited: all.filter((r) => r.edited).length,
    hidden: all.filter((r) => r.published === false).length,
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Revision library</h1>
          <p className="mt-1 text-muted-foreground">
            {counts.total} pages · {counts.free} free · {counts.edited} edited · {counts.hidden} hidden
          </p>
        </div>
        <Button render={<Link href="/admin/resources/new" />}>New page</Button>
      </div>

      <form className="mt-6 flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search pages"
          className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
        />
        <select name="board" defaultValue={board} className="h-9 rounded-lg border border-border bg-background px-2 text-sm">
          <option value="">All boards</option>
          <option value="AQA">AQA</option>
          <option value="WJEC">WJEC</option>
          <option value="ALL">Both boards</option>
        </select>
        <Button type="submit" variant="outline" size="sm" className="h-9">
          Filter
        </Button>
      </form>

      <div className="mt-6 overflow-hidden rounded-2xl border border-border/70">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50 text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Page</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Type</th>
              <th className="px-4 py-2 font-medium">Board</th>
              <th className="px-4 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.slug} className="border-t border-border/60">
                <td className="px-4 py-2.5">
                  <Link href={`/admin/resources/${r.slug}`} className="font-medium hover:text-primary">
                    {r.title}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{r.unit ?? r.slug}</span>
                </td>
                <td className="hidden px-4 py-2.5 text-muted-foreground sm:table-cell">{CATEGORY_LABELS[r.category]}</td>
                <td className="px-4 py-2.5 text-muted-foreground">{r.board === "ALL" ? "Both" : r.board}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1 text-xs">
                    {r.published === false && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-destructive">Hidden</span>}
                    {r.free && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">Free</span>}
                    {r.edited && <span className="rounded-full bg-secondary px-2 py-0.5">Edited</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
