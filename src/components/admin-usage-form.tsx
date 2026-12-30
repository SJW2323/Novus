"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { UsageLimits } from "@/lib/usage";
import type { Tier } from "@/lib/stripe";

const TIERS: { tier: Tier; label: string; price: number }[] = [
  { tier: "bronze", label: "Bronze", price: 20 },
  { tier: "silver", label: "Silver", price: 40 },
  { tier: "gold", label: "Gold", price: 60 },
];
const field = "h-9 w-full rounded-lg border border-border bg-background px-2 text-sm tabular-nums";

export function AdminUsageForm({ initial }: { initial: UsageLimits }) {
  const router = useRouter();
  const [limits, setLimits] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const setTier = (tier: Tier, key: "weeklyMinutes" | "dailyMinutes" | "maxCallMinutes", value: string) =>
    setLimits((l) => ({
      ...l,
      tiers: {
        ...l.tiers,
        [tier]: { ...l.tiers[tier], [key]: key === "dailyMinutes" && value === "" ? null : Number(value) },
      },
    }));
  const setTop = (key: "bonusCallMinutes" | "monthlyMinuteBudget" | "maxConcurrentCalls" | "costPerMinuteGBP", value: string) =>
    setLimits((l) => ({ ...l, [key]: Number(value) }));

  async function save() {
    setBusy(true);
    setNote(null);
    const res = await fetch("/api/admin/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(limits),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; limits?: UsageLimits };
    setBusy(false);
    if (!res.ok) return setNote({ ok: false, text: data.error ?? "Couldn't save." });
    if (data.limits) setLimits(data.limits);
    setNote({ ok: true, text: "Saved. New calls use these limits straight away." });
    router.refresh();
  }

  return (
    <div className="space-y-5 text-sm">
      <div className="-mx-5 overflow-x-auto">
        <table className="w-full">
          <thead className="border-y border-border/60 bg-secondary/30 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-5 py-2 font-medium">Plan</th>
              <th className="px-3 py-2 font-medium">Minutes a week</th>
              <th className="px-3 py-2 font-medium">Minutes a day</th>
              <th className="px-3 py-2 font-medium">Longest call</th>
              <th className="px-5 py-2 font-medium">Worst-case cost a month</th>
            </tr>
          </thead>
          <tbody>
            {TIERS.map(({ tier, label, price }) => {
              const t = limits.tiers[tier];
              const worst = t.weeklyMinutes * 4.33 * limits.costPerMinuteGBP;
              const net = price - (price * 0.022 + 0.2);
              return (
                <tr key={tier} className="border-b border-border/50">
                  <td className="px-5 py-2.5 font-medium">{label} · £{price}</td>
                  <td className="px-3 py-2.5"><input className={field} type="number" min="0" value={t.weeklyMinutes} onChange={(e) => setTier(tier, "weeklyMinutes", e.target.value)} /></td>
                  <td className="px-3 py-2.5"><input className={field} type="number" min="0" placeholder="No limit" value={t.dailyMinutes ?? ""} onChange={(e) => setTier(tier, "dailyMinutes", e.target.value)} /></td>
                  <td className="px-3 py-2.5"><input className={field} type="number" min="5" max="60" value={t.maxCallMinutes} onChange={(e) => setTier(tier, "maxCallMinutes", e.target.value)} /></td>
                  <td className={`px-5 py-2.5 tabular-nums ${worst > net ? "text-rose-400" : "text-muted-foreground"}`}>
                    £{worst.toFixed(2)} of £{net.toFixed(2)} taken
                    {worst > net && <span className="block text-xs">Loses money if fully used</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="text-muted-foreground">Monthly safety budget (call minutes, all students)</span>
          <input className={field} type="number" min="0" value={limits.monthlyMinuteBudget} onChange={(e) => setTop("monthlyMinuteBudget", e.target.value)} />
          <span className="block text-xs text-muted-foreground">New calls pause once this is reached. Match it to your Anam plan.</span>
        </label>
        <label className="space-y-1">
          <span className="text-muted-foreground">Calls at the same time</span>
          <input className={field} type="number" min="1" value={limits.maxConcurrentCalls} onChange={(e) => setTop("maxConcurrentCalls", e.target.value)} />
          <span className="block text-xs text-muted-foreground">Anam Growth allows 5, Professional 10.</span>
        </label>
        <label className="space-y-1">
          <span className="text-muted-foreground">Length of a free bonus call (minutes)</span>
          <input className={field} type="number" min="5" max="60" value={limits.bonusCallMinutes} onChange={(e) => setTop("bonusCallMinutes", e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-muted-foreground">What a call minute costs us (£)</span>
          <input className={field} type="number" min="0" step="0.01" value={limits.costPerMinuteGBP} onChange={(e) => setTop("costPerMinuteGBP", e.target.value)} />
          <span className="block text-xs text-muted-foreground">Avatar plus AI. Used only for the figures on this page.</span>
        </label>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save limits"}</Button>
        {note && <span className={note.ok ? "text-emerald-400" : "text-destructive"}>{note.text}</span>}
      </div>
    </div>
  );
}
