"use server";

import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid({ message: "Invalid id." });
const color = z.enum(["green", "yellow", "orange", "red", "purple", "blue", "sky", "lime", "pink", "gray"]);
const name = z.string().trim().min(1, "Give the label a name.").max(50, "Label names can be at most 50 characters.");
const description = z.string().trim().max(500, "Descriptions can be at most 500 characters.").optional();

export const createLabel = action(z.object({ boardId: id, name, color, description }), async ({ boardId, name, color, description }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("labels")
    .insert({ board_id: boardId, name, color, description: description || null })
    .select("id")
    .single();
  if (error) return fail(friendlyError(error, "Couldn't create the label."));
  return ok({ id: data.id as string });
});

export const updateLabel = action(z.object({ labelId: id, name, color, description }), async ({ labelId, name, color, description }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("labels")
    .update({ name, color, description: description || null })
    .eq("id", labelId)
    .select("id");
  if (error) return fail(friendlyError(error, "Couldn't save the label."));
  if (!data?.length) return fail("You don't have permission to edit this label.");
  return ok();
});

export const deleteLabel = action(z.object({ labelId: id }), async ({ labelId }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("labels").delete().eq("id", labelId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't delete the label."));
  if (!data?.length) return fail("You don't have permission to delete this label.");
  return ok();
});
