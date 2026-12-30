import { createClient } from "@/lib/supabase/server";

export type AdminGate =
  | { state: "none" }
  | { state: "enroll" | "verify"; id: string; email: string | undefined }
  | { state: "ok"; id: string; email: string | undefined; fullName: string | null };

// Where the signed-in user stands with the back office. Admins must also pass
// a second step (a 6-digit code from an authenticator app): "enroll" means
// they haven't set the app up yet, "verify" means they need to enter a code
// for this login. Always re-checked server-side, never trusted from the client.
export async function getAdminGate(): Promise<AdminGate> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { state: "none" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin, full_name")
    .eq("id", user.id)
    .single();
  if (!profile?.is_admin) return { state: "none" };

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") {
    // nextLevel is aal2 only when a verified authenticator exists.
    return { state: aal?.nextLevel === "aal2" ? "verify" : "enroll", id: user.id, email: user.email };
  }
  return { state: "ok", id: user.id, email: user.email, fullName: profile.full_name };
}

// Guard for every /admin page and /api/admin/* route: the admin, only once
// they've passed the authenticator step, otherwise null (callers 403).
export async function requireAdmin() {
  const gate = await getAdminGate();
  if (gate.state !== "ok") return null;
  return { id: gate.id, email: gate.email, fullName: gate.fullName };
}
