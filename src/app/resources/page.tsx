import type { Metadata } from "next";
import Link from "next/link";
import { Lock, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, getAllResources, type Resource, type ResourceCategory } from "@/lib/resources";
import { getLibraryViewer } from "@/lib/resource-access";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "A-level Biology revision library | Novus",
  description:
    "Revision notes for every AQA and WJEC A-level Biology topic, required practicals, maths skills and exam technique.",
};

const BOARDS = ["AQA", "WJEC"] as const;
const CATEGORY_ORDER: ResourceCategory[] = ["topic", "practical", "maths", "exam-technique"];

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const viewer = await getLibraryViewer();
  const board = BOARDS.find((b) => b === params.board) ?? (viewer.board === "WJEC" ? "WJEC" : "AQA");
  const category = CATEGORY_ORDER.find((c) => c === params.category) ?? null;
  const query = (params.q ?? "").trim().toLowerCase().slice(0, 80);

  const all = await getAllResources();
  const visible = all.filter((r) => {
    if (r.board !== "ALL" && r.board !== board) return false;
    if (category && r.category !== category) return false;
    if (query) {
      const haystack = `${r.title} ${r.summary} ${r.topic ?? ""} ${r.body}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const href = (next: { board?: string; category?: string | null; q?: string }) => {
    const sp = new URLSearchParams();
    sp.set("board", next.board ?? board);
    const c = next.category === undefined ? category : next.category;
    if (c) sp.set("category", c);
    const q = next.q ?? params.q;
    if (q) sp.set("q", q);
    return `/resources?${sp.toString()}`;
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Revision library</h1>
          <p className="mt-1 max-w-xl text-muted-foreground">
            Notes for every topic, required practicals, maths skills and exam technique, in mark-scheme language.
          </p>
        </div>
        <div className="flex rounded-full bg-secondary p-1 text-sm">
          {BOARDS.map((b) => (
            <Link
              key={b}
              href={href({ board: b })}
              className={cn(
                "rounded-full px-4 py-1.5 transition-colors",
                b === board ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {b}
            </Link>
          ))}
        </div>
      </div>

      {!viewer.hasPlan && (
        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            Pages marked <span className="font-medium text-primary">Free</span> are open to everyone. The full library
            comes with every Novus plan.
          </p>
          <Button size="sm" render={<Link href={viewer.signedIn ? "/pricing" : "/signup"} />}>
            {viewer.signedIn ? "View plans" : "Try Novus free"}
          </Button>
        </div>
      )}

      <form action="/resources" className="mt-6 flex gap-2">
        <input type="hidden" name="board" value={board} />
        {category && <input type="hidden" name="category" value={category} />}
        <label className="relative flex-1">
          <span className="sr-only">Search the library</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search, e.g. water potential, Krebs cycle, chi-squared"
            className="h-10 w-full rounded-lg border border-border bg-background pr-3 pl-9 text-sm"
          />
        </label>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link
          href={href({ category: null })}
          className={cn("rounded-full px-3 py-1", !category ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground")}
        >
          Everything
        </Link>
        {CATEGORY_ORDER.map((c) => (
          <Link
            key={c}
            href={href({ category: c })}
            className={cn("rounded-full px-3 py-1", category === c ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground")}
          >
            {CATEGORY_LABELS[c]}
          </Link>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="mt-12 text-center text-muted-foreground">
          Nothing matches &ldquo;{params.q}&rdquo;. Try a different word, or ask Novus about it on a call.
        </p>
      ) : (
        CATEGORY_ORDER.filter((c) => visible.some((r) => r.category === c)).map((c) => (
          <section key={c} className="mt-10">
            <h2 className="font-heading text-lg font-semibold">{CATEGORY_LABELS[c]}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {visible
                .filter((r) => r.category === c)
                .map((r) => (
                  <ResourceCard key={r.slug} resource={r} locked={!r.free && !viewer.hasPlan} />
                ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function ResourceCard({ resource, locked }: { resource: Resource; locked: boolean }) {
  return (
    <Link
      href={`/resources/${resource.slug}`}
      className="group flex flex-col gap-1 rounded-2xl border border-border/70 bg-card p-4 transition-colors hover:border-primary/50"
    >
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{resource.unit ?? CATEGORY_LABELS[resource.category]}</span>
        {resource.free ? (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 font-medium text-primary">Free</span>
        ) : locked ? (
          <Lock className="size-3.5" aria-label="Included with a plan" />
        ) : null}
      </div>
      <span className="font-medium group-hover:text-primary">{resource.title}</span>
      {resource.summary && <span className="line-clamp-2 text-sm text-muted-foreground">{resource.summary}</span>}
    </Link>
  );
}
