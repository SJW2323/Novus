"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

// Supabase only allows one reset email per address every 60 seconds.
const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}

function friendlyError(message: string) {
  if (/rate limit|too many|seconds/i.test(message)) {
    return "You've asked for a few links in a row. Wait a minute, then try again, and use only the newest email.";
  }
  return message;
}

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const linkExpired = searchParams.get("error") === "link_expired";

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendLink() {
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });

    setLoading(false);
    if (error) {
      setError(friendlyError(error.message));
      return;
    }
    setSent(true);
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendLink();
  }

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-6 py-20">
      <h1 className="font-heading text-3xl font-semibold">Reset your password</h1>
      <p className="mt-2 text-muted-foreground">
        We&rsquo;ll email you a link to set a new one.
      </p>

      {linkExpired && !sent && (
        <p className="mt-6 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          That reset link has expired or was already used. Enter your email
          below for a fresh one.
        </p>
      )}

      <Card className="mt-8 border-border/70 p-6">
        {sent ? (
          <div className="space-y-4 text-sm text-muted-foreground">
            <p>
              If an account exists for <span className="text-foreground">{email}</span>,
              a reset link is on its way. It can take a couple of minutes, so
              check your spam folder too.
            </p>
            <p>
              The link works once, for an hour. If you ask for another one,
              only the newest email will work.
            </p>
            {error && <p className="text-destructive">{error}</p>}
            <Button
              variant="outline"
              className="w-full"
              onClick={sendLink}
              disabled={loading || cooldown > 0}
            >
              {loading
                ? "Sending…"
                : cooldown > 0
                  ? `Resend link in ${cooldown}s`
                  : "Resend link"}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Sending…" : "Send reset link"}
            </Button>
          </form>
        )}
      </Card>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
