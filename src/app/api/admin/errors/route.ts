import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";

// Mark one problem (or all of them) as dealt with.
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { id, all } = (await request.json().catch(() => ({}))) as { id?: string; all?: boolean };
  const db = createAdminClient();
  const query = db.from("error_events").update({ resolved: true });
  const { error } = all ? await query.eq("resolved", false) : id ? await query.eq("id", id) : { error: { message: "Nothing to resolve" } };
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
