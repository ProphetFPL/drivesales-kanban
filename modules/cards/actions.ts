"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser } from "@/lib/auth";
import { POSITION_PATTERN, positionBetween } from "@/lib/positions";
import { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Key that places a card after every active card in the list. */
async function endOfList(supabase: ServerClient, listId: string): Promise<string> {
  const { data } = await supabase
    .from("cards")
    .select("position")
    .eq("list_id", listId)
    .eq("is_archived", false)
    .order("position", { ascending: false })
    .limit(1);
  return positionBetween((data?.[0]?.position as string | undefined) ?? null, null);
}

const id = z.uuid({ message: "Invalid id." });
const title = z.string().trim().min(1, "Give the card a title.").max(300, "Titles can be at most 300 characters.");
const position = z.string().regex(POSITION_PATTERN, "Invalid position.").max(64);

// Tiptap JSON document. Rendered only through Tiptap (never as raw HTML),
// so it can't inject scripts. Size-limited to keep rows small.
const tiptapDoc = z
  .object({ type: z.literal("doc"), content: z.array(z.unknown()).optional() })
  .passthrough()
  .refine((doc) => JSON.stringify(doc).length <= 100_000, "The description is too long.");

export const createCard = action(z.object({ boardId: id, listId: id, title, position }), async ({ boardId, listId, title, position }) => {
  const me = await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .insert({ board_id: boardId, list_id: listId, title, position, created_by: me.id })
    .select("id")
    .single();
  if (error) return fail(friendlyError(error, "Couldn't create the card."));
  return ok({ id: data.id as string });
});

export const updateCard = action(
  z.object({ cardId: id, title: title.optional(), description: tiptapDoc.nullable().optional() }),
  async ({ cardId, title, description }) => {
    await requireActionUser();
    const patch: Record<string, unknown> = {};
    if (title !== undefined) patch.title = title;
    if (description !== undefined) patch.description = description;
    if (!Object.keys(patch).length) return ok();
    const supabase = await createClient();
    const { data, error } = await supabase.from("cards").update(patch).eq("id", cardId).select("id");
    if (error) return fail(friendlyError(error, "Couldn't save the card."));
    if (!data?.length) return fail("You don't have permission to edit this card.");
    return ok();
  },
);

export const moveCard = action(
  z.object({ cardId: id, listId: id, position: position.optional() }),
  async ({ cardId, listId, position }) => {
    await requireActionUser();
    const supabase = await createClient();
    // The composite foreign key rejects a list from another board.
    const { data, error } = await supabase
      .from("cards")
      .update({ list_id: listId, position: position ?? (await endOfList(supabase, listId)) })
      .eq("id", cardId)
      .eq("is_archived", false)
      .select("id");
    if (error) return fail(friendlyError(error, "Couldn't move the card."));
    if (!data?.length) return fail("You don't have permission to move this card.");
    return ok();
  },
);

export const archiveCard = action(z.object({ cardId: id }), async ({ cardId }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("cards").update({ is_archived: true }).eq("id", cardId).select("board_id");
  if (error) return fail(friendlyError(error, "Couldn't archive the card."));
  if (!data?.length) return fail("You don't have permission to archive this card.");
  revalidatePath(`/boards/${data[0].board_id}/archive`);
  return ok();
});

export const restoreCard = action(
  z.object({ cardId: id, listId: id, position: position.optional() }),
  async ({ cardId, listId, position }) => {
    await requireActionUser();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cards")
      .update({ is_archived: false, list_id: listId, position: position ?? (await endOfList(supabase, listId)) })
      .eq("id", cardId)
      .select("board_id");
    if (error) return fail(friendlyError(error, "Couldn't restore the card."));
    if (!data?.length) return fail("You don't have permission to restore this card.");
    revalidatePath(`/boards/${data[0].board_id}/archive`);
    return ok();
  },
);

export const setCardAssignee = action(z.object({ cardId: id, userId: id, assigned: z.boolean() }), async ({ cardId, userId, assigned }) => {
  const me = await requireActionUser();
  const supabase = await createClient();
  if (assigned) {
    const { error } = await supabase.from("card_assignees").insert({ card_id: cardId, user_id: userId, assigned_by: me.id });
    if (error && error.code !== "23505") return fail(friendlyError(error, "Couldn't assign the employee."));
  } else {
    const { error } = await supabase.from("card_assignees").delete().eq("card_id", cardId).eq("user_id", userId);
    if (error) return fail(friendlyError(error, "Couldn't remove the employee."));
  }
  return ok();
});

export const setCardLabel = action(z.object({ cardId: id, labelId: id, on: z.boolean() }), async ({ cardId, labelId, on }) => {
  await requireActionUser();
  const supabase = await createClient();
  if (on) {
    const { error } = await supabase.from("card_labels").insert({ card_id: cardId, label_id: labelId });
    if (error && error.code !== "23505") return fail(friendlyError(error, "Couldn't add the label."));
  } else {
    const { error } = await supabase.from("card_labels").delete().eq("card_id", cardId).eq("label_id", labelId);
    if (error) return fail(friendlyError(error, "Couldn't remove the label."));
  }
  return ok();
});
