"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

// The second login step for the back office. "enroll": show a QR code to scan
// with Google Authenticator (or any authenticator app), then confirm a code.
// "verify": ask for the current 6-digit code.
export function AdminMfaGate({ mode, email }: { mode: "enroll" | "verify"; email?: string }) {
  const [supabase] = useState(() => createClient());
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) {
        if (!cancelled) setError(listError.message);
        return;
      }
      if (mode === "verify") {
        const verified = factors.totp.find((f) => f.status === "verified");
        if (!cancelled) setFactorId(verified?.id ?? null);
        return;
      }
      // Clear any half-finished setup from an earlier attempt, then start fresh.
      for (const f of factors.all.filter((f) => f.status !== "verified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Novus admin ${new Date().toISOString().slice(0, 10)}`,
        issuer: "Novus Admin",
      });
      if (cancelled) return;
      if (enrollError || !data) {
        setError(enrollError?.message ?? "Couldn't start setup. Refresh to try again.");
        return;
      }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, supabase]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId || code.length !== 6) return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) {
      setBusy(false);
      setCode("");
      setError("That code didn't work. Codes change every 30 seconds, so try the current one.");
      return;
    }
    window.location.reload();
  }

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-6 py-12">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl border border-border/70 bg-card p-8 text-center">
        <ShieldCheck className="mx-auto size-8 text-primary" aria-hidden />
        <h1 className="mt-3 font-heading text-xl font-semibold">
          {mode === "enroll" ? "Protect your back office" : "Enter your code"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {mode === "enroll"
            ? "Open Google Authenticator, tap +, then “Scan a QR code”. Enter the 6-digit code it shows to finish."
            : `Open your authenticator app and enter the 6-digit code for Novus Admin${email ? ` (${email})` : ""}.`}
        </p>

        {mode === "enroll" && (
          <div className="mt-5">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- Supabase returns an SVG data URL
              <img src={qr} alt="QR code to scan with your authenticator app" className="mx-auto size-48 rounded-xl bg-white p-2" />
            ) : (
              <div className="mx-auto size-48 animate-pulse rounded-xl bg-secondary" />
            )}
            {secret && (
              <p className="mt-3 text-xs text-muted-foreground">
                Can&rsquo;t scan? Choose &ldquo;Enter a setup key&rdquo; and type:
                <span className="mt-1 block font-mono text-[11px] tracking-wider break-all text-foreground">{secret}</span>
              </p>
            )}
          </div>
        )}

        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={mode === "verify"}
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="123456"
          aria-label="6-digit code"
          className="mt-5 h-12 w-full rounded-xl border border-border bg-background text-center font-mono text-2xl tracking-[0.4em]"
        />
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        <Button type="submit" className="mt-4 w-full" disabled={busy || code.length !== 6 || !factorId}>
          {busy ? "Checking…" : mode === "enroll" ? "Finish setup" : "Continue"}
        </Button>
        {mode === "verify" && !factorId && !error && (
          <p className="mt-3 text-xs text-muted-foreground">Loading…</p>
        )}
      </form>
    </div>
  );
}
