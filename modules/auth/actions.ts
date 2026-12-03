"use server";

import { z } from "zod";
import { action } from "@/lib/action";
import { fail, ok } from "@/lib/action-result";
import { getCurrentUser, AuthError } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user sets a new password (first sign-in, after a reset, or any
 * time from Settings). Clears the "must change password" flag.
 */
export const changeMyPassword = action(
  z
    .object({
      password: z
        .string()
        .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
        .max(72, "Use at most 72 characters."),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { message: "The two passwords don't match." }),
  async ({ password }) => {
    const me = await getCurrentUser();
    if (!me) throw new AuthError("Your session has ended. Please sign in again.");
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      if (/different from the old|same_password/i.test(error.message)) return fail("Choose a password different from the temporary one.");
      if (/weak|pwned|characters/i.test(error.message)) return fail("That password is too weak. Try a longer one.");
      console.error("[changeMyPassword]", error);
      return fail("Couldn't change your password. Please try again.");
    }
    if (me.must_change_password) {
      // The flag is only writable with the service role (no client grant).
      const { error: flagError } = await createAdminClient().from("profiles").update({ must_change_password: false }).eq("id", me.id);
      if (flagError) console.error("[changeMyPassword] flag", flagError);
    }
    return ok();
  },
);
