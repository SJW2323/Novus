"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const field = "h-9 w-full rounded-lg border border-border bg-background px-3 text-sm";

export function NewDiscountForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("50");
  const [duration, setDuration] = useState<"once" | "repeating" | "forever">("once");
  const [months, setMonths] = useState("3");
  const [expiresAt, setExpiresAt] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [firstTimeOnly, setFirstTimeOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const summary = (() => {
    const off = kind === "percent" ? `${value || "?"}% off` : `£${value || "?"} off`;
    const when = duration === "once" ? "the first month" : duration === "forever" ? "every month" : `the first ${months || "?"} months`;
    return `${off} ${when}${firstTimeOnly ? ", new customers only" : ""}${maxUses ? `, first ${maxUses} people` : ""}${expiresAt ? `, until ${new Date(expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}.`;
  })();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          kind,
          value: Number(value),
          duration,
          months: Number(months),
          expiresAt: expiresAt || null,
          maxUses: maxUses ? Number(maxUses) : null,
          firstTimeOnly,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "That didn't work.");
      setNote({ ok: true, text: `${code.toUpperCase()} is live. People can type it at checkout now.` });
      setCode("");
      router.refresh();
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : "That didn't work." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-sm">
      <label className="block space-y-1">
        <span className="text-muted-foreground">Code people type</span>
        <input className={`${field} font-mono uppercase`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="JANUARY50" required />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-muted-foreground">Discount</span>
          <select className={field} value={kind} onChange={(e) => setKind(e.target.value as "percent" | "amount")}>
            <option value="percent">Percentage off</option>
            <option value="amount">Pounds off</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-muted-foreground">{kind === "percent" ? "Percent" : "Pounds"}</span>
          <input className={field} type="number" min="1" max={kind === "percent" ? 100 : 500} value={value} onChange={(e) => setValue(e.target.value)} required />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-muted-foreground">Applies to</span>
          <select className={field} value={duration} onChange={(e) => setDuration(e.target.value as typeof duration)}>
            <option value="once">First month only</option>
            <option value="repeating">A number of months</option>
            <option value="forever">Every month</option>
          </select>
        </label>
        {duration === "repeating" && (
          <label className="space-y-1">
            <span className="text-muted-foreground">Months</span>
            <input className={field} type="number" min="1" max="24" value={months} onChange={(e) => setMonths(e.target.value)} />
          </label>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-muted-foreground">Ends on (optional)</span>
          <input className={field} type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-muted-foreground">Max uses (optional)</span>
          <input className={field} type="number" min="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="Unlimited" />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={firstTimeOnly} onChange={(e) => setFirstTimeOnly(e.target.checked)} />
        New customers only
      </label>
      <p className="rounded-lg bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">{summary}</p>
      <Button type="submit" disabled={busy || code.length < 3} className="w-full">
        {busy ? "Creating…" : "Create code"}
      </Button>
      {note && <p className={note.ok ? "text-emerald-400" : "text-destructive"}>{note.text}</p>}
    </form>
  );
}

export function DiscountToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="text-xs text-primary hover:underline disabled:opacity-50"
      onClick={async () => {
        if (active && !window.confirm("Switch this code off? People won't be able to use it any more.")) return;
        setBusy(true);
        await fetch("/api/admin/discounts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, active: !active }),
        });
        setBusy(false);
        router.refresh();
      }}
    >
      {active ? "Switch off" : "Switch on"}
    </button>
  );
}
