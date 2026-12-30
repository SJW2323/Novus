"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/markdown";
import { CATEGORY_LABELS, splitChecks, type ResourceCategory } from "@/lib/resources-shared";

interface Draft {
  slug: string;
  title: string;
  summary: string;
  unit: string;
  topic: string;
  board: string;
  category: string;
  free: boolean;
  published: boolean;
  body: string;
}

const input = "h-9 w-full rounded-lg border border-border bg-background px-3 text-sm";

export function AdminResourceEditor({
  initial,
  isNew,
  hasBuiltIn,
  edited = false,
}: {
  initial: Draft;
  isNew: boolean;
  hasBuiltIn: boolean;
  edited?: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  async function send(action: "save" | "hide" | "show" | "reset") {
    if (action === "reset") {
      const prompt = hasBuiltIn
        ? "Undo all your changes and go back to the original page?"
        : "Delete this page for good?";
      if (!window.confirm(prompt)) return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; removed?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");

      if (action === "reset" && data.removed) {
        router.push("/admin/resources");
        return;
      }
      if (action === "hide" || action === "show") set("published", action === "show");
      setMessage({
        ok: true,
        text:
          action === "save" ? "Saved. It's live now." :
          action === "hide" ? "Hidden from students." :
          action === "show" ? "Visible to students again." :
          "Back to the original.",
      });
      if (isNew && action === "save") router.push(`/admin/resources/${draft.slug}`);
      else router.refresh();
      if (action === "reset") window.location.reload();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  const preview = splitChecks(draft.body);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <Link href="/admin/resources" className="text-sm text-muted-foreground hover:text-foreground">
        ← All library pages
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-semibold">{isNew ? "New page" : draft.title || "Untitled"}</h1>
        <div className="flex flex-wrap gap-2">
          {!isNew && (
            <Button variant="outline" size="sm" render={<Link href={`/resources/${draft.slug}`} target="_blank" />}>
              View live
            </Button>
          )}
          {!isNew && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => send(draft.published ? "hide" : "show")}>
              {draft.published ? "Hide" : "Unhide"}
            </Button>
          )}
          {!isNew && (edited || !hasBuiltIn) && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => send("reset")}>
              {hasBuiltIn ? "Reset to original" : "Delete"}
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => send("save")}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      {message && (
        <p className={`mt-3 text-sm ${message.ok ? "text-primary" : "text-destructive"}`} role="status">
          {message.text}
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="text-muted-foreground">Title</span>
          <input className={input} value={draft.title} onChange={(e) => set("title", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="text-muted-foreground">One-line summary (shown on the library card and in Google)</span>
          <input className={input} value={draft.summary} onChange={(e) => set("summary", e.target.value)} />
        </label>
        {isNew && (
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Web address (e.g. aqa-blood-glucose)</span>
            <input
              className={input}
              value={draft.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
            />
          </label>
        )}
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Exam board</span>
          <select className={input} value={draft.board} onChange={(e) => set("board", e.target.value)}>
            <option value="AQA">AQA</option>
            <option value="WJEC">WJEC</option>
            <option value="ALL">Both boards</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Type</span>
          <select className={input} value={draft.category} onChange={(e) => set("category", e.target.value)}>
            {(Object.keys(CATEGORY_LABELS) as ResourceCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Unit / section (optional)</span>
          <input className={input} value={draft.unit} onChange={(e) => set("unit", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Syllabus topic it belongs to (optional)</span>
          <input className={input} value={draft.topic} onChange={(e) => set("topic", e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.free} onChange={(e) => set("free", e.target.checked)} />
          Free for everyone (otherwise plans only)
        </label>
      </div>

      <div className="mt-6 flex gap-1 rounded-full bg-secondary p-1 text-sm w-fit">
        {(["write", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1 ${tab === t ? "bg-background font-medium shadow-sm" : "text-muted-foreground"}`}
          >
            {t === "write" ? "Write" : "Preview"}
          </button>
        ))}
      </div>

      {tab === "write" ? (
        <>
          <textarea
            value={draft.body}
            onChange={(e) => set("body", e.target.value)}
            rows={28}
            className="mt-3 w-full rounded-2xl border border-border bg-background p-4 font-mono text-sm leading-6"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Headings start with ##, bullet points with -, and **bold** words go between double stars. Put
            check-yourself questions at the end under &ldquo;## Check yourself&rdquo;, as lines starting Q: and A:.
          </p>
        </>
      ) : (
        <div className="mt-3 rounded-3xl border border-border/70 bg-card p-6">
          <Markdown>{preview.body}</Markdown>
          {preview.checks.length > 0 && (
            <div className="mt-8 space-y-2 border-t border-border/60 pt-6">
              <h2 className="font-heading text-xl font-semibold">Check yourself</h2>
              {preview.checks.map((c, i) => (
                <p key={i} className="text-sm">
                  <span className="font-medium">Q{i + 1}. {c.q}</span>
                  <br />
                  <span className="text-muted-foreground">{c.a}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
