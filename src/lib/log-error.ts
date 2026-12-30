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
