import type { createClient } from "@/lib/supabase/client";

// Confirmation only ever establishes a session on the auth pages - the
// signup form's direct profile insert never runs when email confirmation is
// required, since signUp() returns no session pre-confirmation. Bootstrap
// the row here instead, from the metadata signUp stashed on the user.
export async function ensureProfileExists(supabase: ReturnType<typeof createClient>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) return;

  await supabase.from("profiles").insert({
    id: user.id,
    full_name: user.user_metadata?.full_name ?? null,
    exam_board: user.user_metadata?.exam_board ?? "AQA",
    referral_code: user.id.slice(0, 8),
  });
}
