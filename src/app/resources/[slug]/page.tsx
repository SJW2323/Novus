import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/markdown";
import { CATEGORY_LABELS, getAllResources, getResource } from "@/lib/resources";
import { getLibraryViewer } from "@/lib/resource-access";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const resource = await getResource(slug);
  if (!resource) return { title: "Revision library | Novus" };
  const board = resource.board === "ALL" ? "A-level" : `${resource.board} A-level`;
  return {
    title: `${resource.title} | ${board} Biology | Novus`,
    description: resource.summary,
  };
}

export default async function ResourcePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [resource, viewer] = await Promise.all([getResource(slug), getLibraryViewer()]);
  if (!resource) notFound();

  const canRead = resource.free || viewer.hasPlan;

  // Other pages to read next: the same syllabus topic first (e.g. its
  // practical), then neighbouring units, then the same kind of page.
  const unitPrefix = (u: string | null) => (u ?? "").split(".").slice(0, 2).join(".");
  const related = (await getAllResources())
    .filter((r) => r.slug !== resource.slug && (r.board === resource.board || r.board === "ALL"))
    .map((r) => ({
      r,
      score:
        (resource.topic && r.topic === resource.topic ? 4 : 0) +
        (resource.unit && unitPrefix(r.unit) === unitPrefix(resource.unit) ? 2 : 0) +
        (r.category === resource.category ? 1 : 0),
    }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.r);

  const backHref = `/resources?board=${resource.board === "ALL" ? viewer.board ?? "AQA" : resource.board}`;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Revision library
      </Link>

      <header className="mt-6">
        <p className="text-sm text-primary">
          {resource.board === "ALL" ? "AQA and WJEC" : resource.board} · {CATEGORY_LABELS[resource.category]}
          {resource.unit ? ` · ${resource.unit}` : ""}
        </p>
        <h1 className="mt-2 font-heading text-3xl font-semibold text-balance">{resource.title}</h1>
        {resource.summary && <p className="mt-2 text-muted-foreground">{resource.summary}</p>}
      </header>

      {canRead ? (
        <>
          <article className="mt-8 rounded-3xl border border-border/70 bg-card p-6 sm:p-8">
            <Markdown>{resource.body}</Markdown>
          </article>

          {resource.checks.length > 0 && (
            <section className="mt-6 rounded-3xl border border-border/70 bg-card p-6 sm:p-8">
              <h2 className="font-heading text-xl font-semibold">Check yourself</h2>
              <p className="mt-1 text-sm text-muted-foreground">Answer in your head, then tap to check.</p>
              <div className="mt-4 space-y-3">
                {resource.checks.map((check, i) => (
                  <details key={i} className="group rounded-2xl border border-border/70 p-4">
                    <summary className="cursor-pointer list-none font-medium marker:hidden">
                      <span className="mr-2 text-primary">Q{i + 1}.</span>
                      {check.q}
                      <span className="mt-1 block text-xs font-normal text-muted-foreground group-open:hidden">Tap to reveal the answer</span>
                    </summary>
                    <p className="mt-3 border-t border-border/60 pt-3 text-sm text-muted-foreground">{check.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {viewer.hasPlan && resource.topic && (
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">Ready to test yourself, or talk it through?</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" render={<Link href="/quizzes" />}>
                  Quick quiz
                </Button>
                <Button size="sm" render={<Link href="/tutor" />}>
                  Talk to Novus
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="mt-8 rounded-3xl border border-border/70 bg-card p-8 text-center">
          <Lock className="mx-auto size-6 text-primary" aria-hidden />
          <h2 className="mt-3 font-heading text-xl font-semibold">Included with every Novus plan</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            The full notes, key terms, common mistakes and check-yourself questions for this page come with any plan,
            alongside your AI tutor, quizzes and flashcards.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button render={<Link href={viewer.signedIn ? "/pricing" : "/signup"} />}>
              {viewer.signedIn ? "View plans" : "Try Novus free"}
            </Button>
            <Button variant="outline" render={<Link href={`${backHref}&category=exam-technique`} />}>
              See free pages
            </Button>
          </div>
        </div>
      )}

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="font-heading text-lg font-semibold">Keep going</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {related.map((r) => (
              <Link key={r.slug} href={`/resources/${r.slug}`} className="rounded-2xl border border-border/70 bg-card p-4 text-sm hover:border-primary/50">
                <span className="text-xs text-muted-foreground">{r.unit ?? CATEGORY_LABELS[r.category]}</span>
                <span className="mt-1 block font-medium">{r.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
