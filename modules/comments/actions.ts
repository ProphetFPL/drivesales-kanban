"use server";

import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid({ message: "Invalid id." });
const content = z.string().trim().min(1, "Write something first.").max(5000, "Comments can be at most 5000 characters.");

/** Every active employee (all three roles) can comment. */
export const addComment = action(z.object({ cardId: id, content }), async ({ cardId, content }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("comments").insert({ card_id: cardId, content }).select("id").single();
  if (error) return fail(friendlyError(error, "Couldn't post the comment."));
  return ok({ id: data.id as string });
});

export const editComment = action(z.object({ commentId: id, content }), async ({ commentId, content }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("comments").update({ content }).eq("id", commentId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't save the comment."));
  if (!data?.length) return fail("You can only edit your own comments.");
  return ok();
});

export const deleteComment = action(z.object({ commentId: id }), async ({ commentId }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("comments").delete().eq("id", commentId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't delete the comment."));
  if (!data?.length) return fail("You can only delete your own comments.");
  return ok();
});
