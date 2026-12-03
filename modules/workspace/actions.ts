"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireWorkspaceAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const updateWorkspace = action(
  z.object({
    name: z.string().trim().min(1, "Enter a workspace name.").max(100),
    description: z.string().trim().max(1000).optional(),
    allowedEmailDomain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/, "Enter a domain like drivesales.com.")
      .or(z.literal("")),
  }),
  async ({ name, description, allowedEmailDomain }) => {
    await requireWorkspaceAdmin();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("workspace")
      .update({ name, description: description || null, allowed_email_domain: allowedEmailDomain || null })
      .not("id", "is", null)
      .select("id");
    if (error) return fail(friendlyError(error, "Couldn't save the workspace settings."));
    if (!data?.length) return fail("You don't have permission to change workspace settings.");
    revalidatePath("/", "layout");
    return ok();
  },
);
