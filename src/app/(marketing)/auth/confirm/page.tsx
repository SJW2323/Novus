"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { ensureProfileExists } from "@/lib/ensure-profile";

// Where the links in Novus's emails land (password reset and sign-up
// confirmation - see DEPLOY.md for the email templates).
//
// The one-time code in the link is only used when the student presses the
// button below, never on page load. Email apps and inbox security scanners
// often open links automatically to check them, and if the code were used
// on load the scanner would use it up and the student would get "link
// expired". This also works in any browser, unlike the default link, which
// only works in the browser that asked for it.
const VALID_TYPES: EmailOtpType[] = ["recovery", "signup", "email", "invite", "magiclink", "email_change"];

export default function AuthConfirmPage() {
  return (
    <Suspense>
      <AuthConfirm />
    </Suspense>
  );
}

function AuthConfirm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type") as EmailOtpType | null;
  const type = rawType && VALID_TYPES.includes(rawType) ? rawType : null;
  const isRecovery = type === "recovery";
  const next = searchParams.get("next") ?? (isRecovery ? "/reset-password" : "/dashboard");
  // Only ever send people somewhere on this site after confirming.
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleContinue() {
    if (!tokenHash || !type) return;
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });

    if (error) {
      setLoading(false);
      setFailed(true);
      return;
    }

    if (!isRecovery) {
      await ensureProfileExists(supabase);
      await fetch("/api/referral/claim", { method: "POST" }).catch(() => {});
    }
    router.replace(isRecovery ? "/reset-password" : safeNext);
  }

  const brokenLink = !tokenHash || !type;

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-6 py-20">
      <h1 className="font-heading text-3xl font-semibold">
        {isRecovery ? "Reset your password" : "Confirm your email"}
      </h1>

      <Card className="mt-8 border-border/70 p-6">
        {brokenLink || failed ? (
          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              {brokenLink
                ? "This link is incomplete. Try copying the whole link from the email into your browser."
                : "This link has expired or has already been used. Links work once and last an hour, and only the newest email you were sent will work."}
            </p>
            <Button
              className="w-full"
              render={<Link href={isRecovery ? "/forgot-password" : "/login"} />}
            >
              {isRecovery ? "Send me a new link" : "Back to log in"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {isRecovery
                ? "Press continue to choose a new password."
                : "Press continue to finish setting up your account."}
            </p>
            <Button className="w-full" onClick={handleContinue} disabled={loading}>
              {loading ? "Checking…" : "Continue"}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
