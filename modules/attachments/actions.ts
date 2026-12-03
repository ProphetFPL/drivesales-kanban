"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser } from "@/lib/auth";
import { ATTACHMENT_BUCKET, MAX_ATTACHMENT_BYTES } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { BoardPermissions } from "@/types/domain";
import { mimeFor, safeFileName } from "./file-types";

const id = z.uuid({ message: "Invalid id." });
const fileMeta = z.object({
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().positive().max(MAX_ATTACHMENT_BYTES, "Files can be at most 25 MB."),
});

async function loadManageableCard(cardId: string) {
  const supabase = await createClient();
  const { data: card } = await supabase.from("cards").select("id, board_id").eq("id", cardId).maybeSingle();
  if (!card) return { supabase, card: null, canManage: false };
  const { data: perms } = await supabase.rpc("my_board_permissions", { p_board_id: card.board_id });
  return { supabase, card, canManage: Boolean((perms as BoardPermissions | null)?.can_manage) };
}

/**
 * Step 1 of an upload: checks permission, type and size, and returns the
 * storage path the browser must upload to. The path is chosen here, not by
 * the browser. (Storage RLS re-checks the board on upload.)
 */
export const prepareAttachmentUpload = action(fileMeta.extend({ cardId: id }), async ({ cardId, fileName }) => {
  await requireActionUser();
  const contentType = mimeFor(fileName);
  if (!contentType) return fail("That file type isn't allowed. Use PDF, images, Word, Excel, PowerPoint, CSV, TXT or ZIP.");
  const { card, canManage } = await loadManageableCard(cardId);
  if (!card) return fail("This card no longer exists.");
  if (!canManage) return fail("You don't have permission to add attachments on this board.");
  const path = `boards/${card.board_id}/cards/${card.id}/${randomUUID()}/${safeFileName(fileName)}`;
  return ok({ path, contentType });
});

/** Step 2: after the browser uploaded the file, record its metadata. */
export const finalizeAttachmentUpload = action(
  fileMeta.extend({ cardId: id, path: z.string().max(500) }),
  async ({ cardId, path, fileName, fileSize }) => {
    const me = await requireActionUser();
    const contentType = mimeFor(fileName);
    if (!contentType) return fail("That file type isn't allowed.");
    const { supabase, card, canManage } = await loadManageableCard(cardId);
    if (!card || !canManage) return fail("You don't have permission to add attachments on this board.");

    const prefix = `boards/${card.board_id}/cards/${card.id}/`;
    if (!path.startsWith(prefix) || path.includes("..")) return fail("Invalid upload.");

    // Confirm the object really exists before pointing at it.
    const folder = path.slice(0, path.lastIndexOf("/"));
    const objectName = path.slice(path.lastIndexOf("/") + 1);
    const { data: listing } = await supabase.storage.from(ATTACHMENT_BUCKET).list(folder, { limit: 5 });
    const object = listing?.find((o) => o.name === objectName);
    if (!object) return fail("The upload didn't finish. Please try again.");

    const size = Number((object.metadata as { size?: number } | null)?.size ?? fileSize);
    const { data, error } = await supabase
      .from("attachments")
      .insert({
        card_id: cardId,
        uploaded_by: me.id,
        file_name: fileName.slice(0, 255),
        file_path: path,
        file_type: contentType,
        file_size: size,
      })
      .select("id")
      .single();
    if (error) {
      await supabase.storage.from(ATTACHMENT_BUCKET).remove([path]);
      return fail(friendlyError(error, "Couldn't save the attachment."));
    }
    return ok({ id: data.id as string });
  },
);

/** Short-lived signed URL (60 s). Files never have permanent public URLs. */
export const getAttachmentUrl = action(
  z.object({ attachmentId: id, download: z.boolean().default(true) }),
  async ({ attachmentId, download }) => {
    await requireActionUser();
    const supabase = await createClient();
    const { data: att } = await supabase.from("attachments").select("file_path, file_name").eq("id", attachmentId).maybeSingle();
    if (!att) return fail("This attachment no longer exists.");
    const { data, error } = await supabase.storage
      .from(ATTACHMENT_BUCKET)
      .createSignedUrl(att.file_path, 60, download ? { download: att.file_name } : undefined);
    if (error || !data) return fail("Couldn't open the file. Please try again.");
    return ok({ url: data.signedUrl });
  },
);

export const deleteAttachment = action(z.object({ attachmentId: id }), async ({ attachmentId }) => {
  await requireActionUser();
  const supabase = await createClient();
  const { data: att } = await supabase.from("attachments").select("id, file_path, board_id").eq("id", attachmentId).maybeSingle();
  if (!att) return fail("This attachment no longer exists.");
  const { data: perms } = await supabase.rpc("my_board_permissions", { p_board_id: att.board_id });
  if (!(perms as BoardPermissions | null)?.can_manage) return fail("You don't have permission to delete attachments on this board.");

  const { error: storageError } = await supabase.storage.from(ATTACHMENT_BUCKET).remove([att.file_path]);
  if (storageError) return fail("Couldn't delete the file. Please try again.");
  const { error } = await supabase.from("attachments").delete().eq("id", attachmentId);
  if (error) return fail(friendlyError(error, "Couldn't delete the attachment."));
  return ok();
});
