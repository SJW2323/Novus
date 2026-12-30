import { createAdminClient } from "@/lib/supabase/admin";
import bundled from "@/content/resources.json";

// The revision library. Built-in pages live in content/resources/*.md and
// are bundled into src/content/resources.json (scripts/build-resources.mjs).
// Anything changed in the admin area is stored in the resource_edits table
// and shown instead of the built-in version.

export * from "@/lib/resources-shared";
import { joinChecks, splitChecks, type Resource, type ResourceBoard, type ResourceCategory } from "@/lib/resources-shared";

const BUILT_IN = bundled as Resource[];

interface ResourceEditRow {
  slug: string;
  board: ResourceBoard | null;
  category: ResourceCategory | null;
  unit: string | null;
  title: string | null;
  topic: string | null;
  summary: string | null;
  body: string | null;
  free: boolean | null;
  published: boolean;
}

function applyEdit(base: Resource | undefined, edit: ResourceEditRow): Resource | null {
  const fullBody = edit.body ?? (base ? joinChecks(base.body, base.checks) : null);
  const board = edit.board ?? base?.board;
  const category = edit.category ?? base?.category;
  const title = edit.title ?? base?.title;
  if (!fullBody || !board || !category || !title) return null;
  const { body, checks } = splitChecks(fullBody);
  return {
    slug: edit.slug,
    board,
    category,
    unit: edit.unit ?? base?.unit ?? null,
    title,
    topic: edit.topic ?? base?.topic ?? null,
    summary: edit.summary ?? base?.summary ?? "",
    free: edit.free ?? base?.free ?? false,
    order: base?.order ?? 999,
    body,
    checks,
    edited: true,
    published: edit.published,
  };
}

// Every page, built-in and admin-made, with admin edits applied. Hidden
// pages are included only when `includeHidden` is set (the admin area).
export async function getAllResources({ includeHidden = false } = {}): Promise<Resource[]> {
  let edits: ResourceEditRow[] = [];
  try {
    const { data } = await createAdminClient()
      .from("resource_edits")
      .select("slug, board, category, unit, title, topic, summary, body, free, published");
    edits = (data as ResourceEditRow[] | null) ?? [];
  } catch {
    // Before the table exists (or if the database is unreachable) the
    // built-in library still works.
    edits = [];
  }

  const bySlug = new Map<string, Resource>(BUILT_IN.map((r) => [r.slug, { ...r, published: true }]));
  for (const edit of edits) {
    const merged = applyEdit(bySlug.get(edit.slug), edit);
    if (merged) bySlug.set(edit.slug, merged);
  }

  return [...bySlug.values()]
    .filter((r) => includeHidden || r.published !== false)
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category) ||
        (a.unit ?? "").localeCompare(b.unit ?? "", undefined, { numeric: true }) ||
        a.order - b.order ||
        a.title.localeCompare(b.title),
    );
}

export async function getResource(slug: string, options?: { includeHidden?: boolean }) {
  const all = await getAllResources(options);
  return all.find((r) => r.slug === slug) ?? null;
}

export function getBuiltInResource(slug: string) {
  return BUILT_IN.find((r) => r.slug === slug) ?? null;
}

// The notes page for a syllabus topic, so quizzes, the dashboard and the
// tutor can link straight to it.
export async function findTopicResource(board: string, topicName: string) {
  const all = await getAllResources();
  const name = topicName.trim().toLowerCase();
  return (
    all.find((r) => r.category === "topic" && r.board === board && r.topic?.toLowerCase() === name) ?? null
  );
}
