"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser, requireWorkspaceAdmin } from "@/lib/auth";
import { ATTACHMENT_BUCKET } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid({ message: "Invalid id." });
const boardName = z.string().trim().min(1, "Give the board a name.").max(100, "Board names can be at most 100 characters.");
const description = z.string().trim().max(2000, "Descriptions can be at most 2000 characters.").optional();

export const createBoard = action(
  z.object({
    name: boardName,
    description,
    templateId: id.nullable(),
    adminIds: z.array(id).max(50).default([]),
  }),
  async ({ name, description, templateId, adminIds }) => {
    await requireWorkspaceAdmin();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_board", {
      p_name: name,
      p_description: description ?? null,
      p_template_id: templateId,
      p_admin_ids: adminIds,
    });
    if (error) return fail(friendlyError(error, "Couldn't create the board."));
    revalidatePath("/boards");
    revalidatePath("/");
    return ok({ id: data as string });
  },
);

export const updateBoard = action(z.object({ boardId: id, name: boardName, description }), async ({ boardId, name, description }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("boards")
    .update({ name, description: description || null })
    .eq("id", boardId)
    .select("id");
  if (error) return fail(friendlyError(error, "Couldn't save the board."));
  if (!data?.length) return fail("You don't have permission to edit this board.");
  revalidatePath("/boards");
  revalidatePath(`/boards/${boardId}`);
  return ok();
});

export const deleteBoard = action(z.object({ boardId: id, confirmName: z.string() }), async ({ boardId, confirmName }) => {
  await requireWorkspaceAdmin();
  const supabase = await createClient();

  const { data: board } = await supabase.from("boards").select("id, name").eq("id", boardId).maybeSingle();
  if (!board) return fail("This board no longer exists.");
  if (board.name.trim() !== confirmName.trim()) return fail("Type the board name exactly to confirm.");

  // Remember the board's files before the rows disappear.
  const { data: files } = await supabase.from("attachments").select("file_path").eq("board_id", boardId);

  const { data: deleted, error } = await supabase.from("boards").delete().eq("id", boardId).select("id");
  if (error) return fail(friendlyError(error, "Couldn't delete the board."));
  if (!deleted?.length) return fail("You don't have permission to delete this board.");

  // Remove the files from Storage. The caller is a verified workspace admin and
  // the board is gone (so Storage RLS can no longer resolve it): service role.
  const paths = (files ?? []).map((f) => f.file_path as string);
  if (paths.length) {
    const admin = createAdminClient();
    for (let i = 0; i < paths.length; i += 100) {
      const { error: storageError } = await admin.storage.from(ATTACHMENT_BUCKET).remove(paths.slice(i, i + 100));
      if (storageError) console.error("[deleteBoard] storage cleanup failed", storageError);
    }
  }

  revalidatePath("/boards");
  revalidatePath("/");
  return ok();
});

export const addBoardAdmin = action(z.object({ boardId: id, userId: id }), async ({ boardId, userId }) => {
  const me = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("board_admins").insert({ board_id: boardId, user_id: userId, assigned_by: me.id });
  if (error) return fail(friendlyError(error, "Couldn't appoint the board administrator."));
  revalidatePath(`/boards/${boardId}/settings`);
  revalidatePath("/boards");
  return ok();
});

export const removeBoardAdmin = action(z.object({ boardId: id, userId: id }), async ({ boardId, userId }) => {
  await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("board_admins").delete().eq("board_id", boardId).eq("user_id", userId);
  if (error) return fail(friendlyError(error, "Couldn't remove the board administrator."));
  revalidatePath(`/boards/${boardId}/settings`);
  revalidatePath("/boards");
  return ok();
});
