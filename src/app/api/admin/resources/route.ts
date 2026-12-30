import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBuiltInResource, type ResourceBoard, type ResourceCategory } from "@/lib/resources";

const BOARDS: ResourceBoard[] = ["AQA", "WJEC", "ALL"];
const CATEGORIES: ResourceCategory[] = ["topic", "exam-technique", "practical", "maths"];
const SLUG = /^[a-z0-9][a-z0-9-]{1,79}$/;

interface Body {
  action?: "save" | "hide" | "show" | "reset";
  slug?: string;
  title?: string;
  summary?: string;
  unit?: string;
  topic?: string;
  board?: string;
  category?: string;
  free?: boolean;
  body?: string;
}

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : null;

// Saves the admin's changes to a library page. Built-in pages are never
// overwritten: the change is stored in resource_edits and "reset" deletes it.
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const input = (await request.json().catch(() => ({}))) as Body;
  const slug = typeof input.slug === "string" ? input.slug : "";
  if (!SLUG.test(slug)) return NextResponse.json({ error: "Use lowercase letters, numbers and dashes for the address." }, { status: 400 });

  const db = createAdminClient();
  const builtIn = getBuiltInResource(slug);
  const stamp = { updated_at: new Date().toISOString(), updated_by: admin.id };

  if (input.action === "reset") {
    const { error } = await db.from("resource_edits").delete().eq("slug", slug);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, removed: !builtIn });
  }

  if (input.action === "hide" || input.action === "show") {
    const { error } = await db
      .from("resource_edits")
      .upsert({ slug, published: input.action === "show", ...stamp }, { onConflict: "slug" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const title = text(input.title, 160);
  const body = text(input.body, 60_000);
  const board = BOARDS.find((b) => b === input.board);
  const category = CATEGORIES.find((c) => c === input.category);
  if (!title || !body || !board || !category) {
    return NextResponse.json({ error: "A page needs a title, exam board, type and some content." }, { status: 400 });
  }

  const { error } = await db.from("resource_edits").upsert(
    {
      slug,
      title,
      body,
      board,
      category,
      summary: text(input.summary, 400) ?? "",
      unit: text(input.unit, 40) || null,
      topic: text(input.topic, 160) || null,
      free: input.free === true,
      ...stamp,
    },
    { onConflict: "slug" },
  );
  if (error) {
    const missing = error.message.includes("resource_edits");
    return NextResponse.json(
      { error: missing ? "Run the 0013 library SQL in Supabase first." : error.message },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}
