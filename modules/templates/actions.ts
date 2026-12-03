"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireWorkspaceAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const saveTemplate = action(
  z.object({
    templateId: z.uuid().nullable(),
    name: z.string().trim().min(1, "Give the template a name.").max(100),
    description: z.string().trim().max(1000).optional(),
    lists: z
      .array(z.object({ name: z.string().trim().min(1, "Every list needs a name.").max(100), isDoneList: z.boolean() }))
      .min(1, "A template needs at least one list.")
      .max(30, "A template can have at most 30 lists."),
  }),
  async ({ templateId, name, description, lists }) => {
    await requireWorkspaceAdmin();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("save_template", {
      p_template_id: templateId,
      p_name: name,
      p_description: description ?? null,
      p_lists: lists.map((l) => ({ name: l.name, is_done_list: l.isDoneList })),
    });
    if (error) return fail(friendlyError(error, "Couldn't save the template."));
    revalidatePath("/settings/templates");
    return ok({ id: data as string });
  },
);

export const deleteTemplate = action(z.object({ templateId: z.uuid() }), async ({ templateId }) => {
  await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("board_templates").delete().eq("id", templateId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't delete the template."));
  if (!data?.length) return fail("You don't have permission to delete templates.");
  revalidatePath("/settings/templates");
  return ok();
});
