"use server";

import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser } from "@/lib/auth";
import { POSITION_PATTERN } from "@/lib/positions";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid({ message: "Invalid id." });
const listName = z.string().trim().min(1, "Give the list a name.").max(100, "List names can be at most 100 characters.");
const position = z.string().regex(POSITION_PATTERN, "Invalid position.").max(64);

export const createList = action(z.object({ boardId: id, name: listName, position }), async ({ boardId, name, position }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("lists").insert({ board_id: boardId, name, position }).select("id").single();
  if (error) return fail(friendlyError(error, "Couldn't add the list."));
  return ok({ id: data.id as string });
});

export const updateList = action(
  z.object({ listId: id, name: listName.optional(), isDoneList: z.boolean().optional(), position: position.optional() }),
  async ({ listId, name, isDoneList, position }) => {
    await requireActionUser();
    const patch: Record<string, unknown> = {};
    if (name !== undefined) patch.name = name;
    if (isDoneList !== undefined) patch.is_done_list = isDoneList;
    if (position !== undefined) patch.position = position;
    if (!Object.keys(patch).length) return ok();
    const supabase = await createClient();
    const { data, error } = await supabase.from("lists").update(patch).eq("id", listId).select("id");
    if (error) return fail(friendlyError(error, "Couldn't update the list."));
    if (!data?.length) return fail("You don't have permission to change this list.");
    return ok();
  },
);

export const deleteList = action(z.object({ listId: id }), async ({ listId }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("lists").delete().eq("id", listId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't delete the list."));
  if (!data?.length) return fail("You don't have permission to delete this list.");
  return ok();
});
