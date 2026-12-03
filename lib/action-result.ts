/**
 * Every server action returns this envelope instead of throwing, so the UI can
 * show an understandable message (spec §12) and keep its optimistic state in sync.
 */
export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T>;
export function ok(): ActionResult<void>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

interface PgLikeError {
  code?: string;
  message?: string;
}

/** Turn a Supabase/Postgres error into a message an employee can act on. */
export function friendlyError(error: PgLikeError | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  const msg = error.message ?? "";
  if (error.code === "42501" || /row-level security|permission denied/i.test(msg)) {
    // Our own permission errors carry a readable message; Postgres' don't.
    if (error.code === "42501" && msg && !/row-level security|permission denied/i.test(msg)) return msg;
    return "You don't have permission to do that.";
  }
  if (error.code === "P0001" || error.code === "P0002" || error.code === "22023") return msg || fallback;
  if (error.code === "23505") return "That already exists.";
  if (error.code === "23503") return "Something this refers to no longer exists. Refresh and try again.";
  if (error.code === "23502") return msg || "A required value is missing.";
  if (error.code === "23514") return "Some of the values aren't valid.";
  if (error.code === "PGRST116") return "That item no longer exists.";
  return fallback;
}
