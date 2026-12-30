import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeLimits, saveUsageLimits } from "@/lib/usage";

// Saves the call limits from Admin > Usage & limits.
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const limits = sanitizeLimits(body);
  const { error } = await saveUsageLimits(createAdminClient(), limits);
  if (error) {
    const missing = error.message.includes("app_settings");
    return NextResponse.json({ error: missing ? "Run the 0015 SQL in Supabase first." : error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, limits });
}
