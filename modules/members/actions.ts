"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser, requireWorkspaceAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { generateTempPassword } from "@/lib/temp-password";

const id = z.uuid({ message: "Invalid id." });

/**
 * Creates an employee account (workspace admins only) with a temporary
 * password that the admin hands to the employee. At first sign-in the
 * employee must choose their own password. Uses the service role because
 * Supabase reserves user creation for it; the caller is verified first.
 * A trigger creates the profile and the welcome notification.
 */
export const createEmployee = action(
  z.object({
    fullName: z.string().trim().min(1, "Enter the employee's name.").max(120),
    email: z.email("Enter a valid email address.").trim().toLowerCase(),
  }),
  async ({ fullName, email }) => {
    await requireWorkspaceAdmin();
    const supabase = await createClient();
    const { data: ws } = await supabase.from("workspace").select("allowed_email_domain").maybeSingle();
    const domain = ws?.allowed_email_domain as string | null | undefined;
    if (domain && !email.endsWith(`@${domain}`)) {
      return fail(`Use a company email address ending in @${domain}.`);
    }

    const tempPassword = generateTempPassword();
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return fail("An account with that email already exists.");
      if (/company email/i.test(error.message)) return fail(error.message);
      console.error("[createEmployee]", error);
      return fail("Couldn't create the account. Please try again.");
    }
    await admin.from("profiles").update({ must_change_password: true }).eq("id", data.user.id);
    revalidatePath("/members");
    return ok({ id: data.user.id, tempPassword });
  },
);

/** Gives an employee a new temporary password (e.g. they forgot theirs). */
export const resetEmployeePassword = action(z.object({ userId: id }), async ({ userId }) => {
  const me = await requireWorkspaceAdmin();
  if (userId === me.id) return fail("Change your own password in Settings.");
  const tempPassword = generateTempPassword();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, { password: tempPassword });
  if (error) {
    console.error("[resetEmployeePassword]", error);
    return fail("Couldn't reset the password. Please try again.");
  }
  await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
  return ok({ tempPassword });
});

export const setEmployeeRole = action(z.object({ userId: id, role: z.enum(["workspace_admin", "member"]) }), async ({ userId, role }) => {
  await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ role }).eq("id", userId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't change the role."));
  if (!data?.length) return fail("You don't have permission to change roles.");
  revalidatePath("/members");
  return ok();
});

/**
 * Deactivate instead of delete: history (comments, assignments, activity)
 * stays intact. The user is also banned in Supabase Auth so they can't sign in.
 */
export const setEmployeeActive = action(z.object({ userId: id, active: z.boolean() }), async ({ userId, active }) => {
  const me = await requireWorkspaceAdmin();
  if (userId === me.id && !active) return fail("You can't deactivate your own account.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ is_active: active }).eq("id", userId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't change the account status."));
  if (!data?.length) return fail("You don't have permission to change account status.");

  const admin = createAdminClient();
  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: active ? "none" : "876000h", // ~100 years
  });
  if (banError) console.error("[setEmployeeActive] ban update failed", banError);
  revalidatePath("/members");
  return ok();
});

export const updateMyName = action(z.object({ fullName: z.string().trim().min(1, "Enter your name.").max(120) }), async ({ fullName }) => {
  const me = await requireActionUser();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", me.id);
  if (error) return fail(friendlyError(error, "Couldn't save your name."));
  revalidatePath("/settings");
  return ok();
});
