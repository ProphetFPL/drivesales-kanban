import "server-only";
import { z } from "zod";
import { AuthError } from "@/lib/auth";
import { fail, type ActionResult } from "@/lib/action-result";

/**
 * Wraps a server action: validates input with Zod and converts thrown errors
 * into a friendly ActionResult. Authorization happens inside each action
 * (requireActionUser / requireWorkspaceAdmin) and again in the database (RLS).
 */
export function action<S extends z.ZodType, T>(
  schema: S,
  handler: (input: z.infer<S>) => Promise<ActionResult<T>>,
): (input: z.input<S>) => Promise<ActionResult<T>> {
  return async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return fail(first?.message ?? "Some of the values aren't valid.");
    }
    try {
      return await handler(parsed.data);
    } catch (e) {
      if (e instanceof AuthError) return fail(e.message);
      // Next.js control-flow errors (redirect/notFound) must propagate.
      if (e && typeof e === "object" && "digest" in e) throw e;
      console.error("[action] unexpected error", e);
      return fail("Something went wrong. Please try again.");
    }
  };
}
