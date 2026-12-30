import { createClient } from "@/lib/supabase/server";
import { hasActivePlan } from "@/lib/stripe";

// Who is looking at the library: whether they can open paid pages, and which
// exam board to show first.
export async function getLibraryViewer() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { signedIn: false, hasPlan: false, board: null as string | null };

  const [{ data: subscription }, { data: profile }] = await Promise.all([
    supabase.from("subscriptions").select("tier, status").eq("student_id", user.id).maybeSingle(),
    supabase.from("profiles").select("exam_board").eq("id", user.id).maybeSingle(),
  ]);
  return { signedIn: true, hasPlan: hasActivePlan(subscription), board: profile?.exam_board ?? null };
}
