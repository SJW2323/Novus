import { createAdminClient } from "@/lib/supabase/admin";

// Records a problem for Admin > Error log, as well as the hosting logs.
// Never throws: logging must not turn a small failure into a bigger one.
export async function logError(
  area: string,
  message: string,
  options: { detail?: unknown; studentId?: string | null } = {},
) {
  console.error(`[${area}] ${message}`, options.detail ?? "");
  try {
    const detail =
      options.detail instanceof Error
        ? { error: options.detail.message }
        : options.detail === undefined
          ? null
          : JSON.parse(JSON.stringify(options.detail));
    await createAdminClient()
      .from("error_events")
      .insert({ area, message: message.slice(0, 500), detail, student_id: options.studentId ?? null });
  } catch {
    // The table may not exist yet, or the database may be the thing that failed.
  }
}

// Like logError, but skips it if the same message was already logged and not
// dealt with in the last few hours, so a repeating problem shows up once.
export async function logErrorOnce(area: string, message: string, withinHours = 6, options: { detail?: unknown } = {}) {
  try {
    const { count } = await createAdminClient()
      .from("error_events")
      .select("id", { count: "exact", head: true })
      .eq("area", area)
      .eq("message", message.slice(0, 500))
      .eq("resolved", false)
      .gte("created_at", new Date(Date.now() - withinHours * 60 * 60 * 1000).toISOString());
    if ((count ?? 0) > 0) return;
  } catch {
    // fall through and log
  }
  await logError(area, message, options);
}
