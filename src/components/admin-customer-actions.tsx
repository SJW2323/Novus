"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type Tier = "bronze" | "silver" | "gold";

// Quick actions on a customer's page. Real paid subscriptions are managed in
// Stripe (refunds, cancelling, changing plan) so billing never gets out of
// step; plans can only be granted here for people without one ("comps").
export function AdminCustomerActions({
  studentId,
  bonusSessions,
  trialUsed,
  isAdmin,
  hasStripeSubscription,
  stripeUrl,
  compTier,
  compActive,
}: {
  studentId: string;
  bonusSessions: number;
  trialUsed: boolean;
  isAdmin: boolean;
  hasStripeSubscription: boolean;
  stripeUrl: string | null;
  compTier: Tier | null;
  compActive: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [tier, setTier] = useState<Tier>(compTier ?? "silver");

  async function patch(key: string, body: Record<string, unknown>, done: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key);
    setNote(null);
    try {
      const res = await fetch(`/api/admin/customers/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work.");
      setNote({ ok: true, text: done });
      router.refresh();
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "That didn't work." });
    } finally {
      setBusy(null);
    }
  }

  const row = "flex flex-wrap items-center justify-between gap-3 border-b border-border/60 py-3 last:border-0";

  return (
    <div className="text-sm">
      <div className={row}>
        <div>
          <p className="font-medium">Free sessions</p>
          <p className="text-xs text-muted-foreground">{bonusSessions} extra call{bonusSessions === 1 ? "" : "s"} on top of their plan</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => patch("b1", { bonusSessionsDelta: 1 }, "Gave 1 free session.")}>+1</Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => patch("b3", { bonusSessionsDelta: 3 }, "Gave 3 free sessions.")}>+3</Button>
          {bonusSessions > 0 && (
            <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => patch("b-", { bonusSessionsDelta: -1 }, "Removed 1 session.")}>−1</Button>
          )}
        </div>
      </div>

      <div className={row}>
        <div>
          <p className="font-medium">Free trial call</p>
          <p className="text-xs text-muted-foreground">{trialUsed ? "Already used" : "Not used yet"}</p>
        </div>
        {trialUsed && (
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => patch("trial", { trialUsed: false }, "They can take a free trial call again.")}>
            Give trial back
          </Button>
        )}
      </div>

      <div className={row}>
        <div>
          <p className="font-medium">Plan</p>
          <p className="text-xs text-muted-foreground">
            {hasStripeSubscription
              ? "Paid through Stripe. Refund, cancel or change plan there."
              : compActive
                ? `Free ${compTier} plan given from here`
                : "Give a plan for free (e.g. a school, influencer or support case)"}
          </p>
        </div>
        {hasStripeSubscription ? (
          stripeUrl && (
            <Button size="sm" variant="outline" render={<a href={stripeUrl} target="_blank" rel="noreferrer" />}>
              Open in Stripe
            </Button>
          )
        ) : (
          <div className="flex gap-2">
            <select value={tier} onChange={(e) => setTier(e.target.value as Tier)} className="h-8 rounded-md border border-border bg-background px-2 text-sm">
              <option value="bronze">Bronze</option>
              <option value="silver">Silver</option>
              <option value="gold">Gold</option>
            </select>
            <Button size="sm" disabled={!!busy} onClick={() => patch("comp", { tier, status: "active" }, `Gave a free ${tier} plan.`)}>
              {compActive ? "Change" : "Give plan"}
            </Button>
            {compActive && (
              <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => patch("uncomp", { status: "canceled" }, "Free plan removed.", "Remove their free plan?")}>
                Remove
              </Button>
            )}
          </div>
        )}
      </div>

      <div className={row}>
        <div>
          <p className="font-medium">Admin access</p>
          <p className="text-xs text-muted-foreground">{isAdmin ? "Can open this back office" : "Normal student account"}</p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          disabled={!!busy}
          onClick={() =>
            patch(
              "admin",
              { isAdmin: !isAdmin },
              isAdmin ? "Admin access removed." : "They're now an admin.",
              isAdmin ? "Remove their admin access?" : "Give this person full access to the back office, including customer details and money?",
            )
          }
        >
          {isAdmin ? "Remove admin" : "Make admin"}
        </Button>
      </div>

      {note && <p className={`mt-3 text-sm ${note.ok ? "text-emerald-400" : "text-destructive"}`}>{note.text}</p>}
    </div>
  );
}
