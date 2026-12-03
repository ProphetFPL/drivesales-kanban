"use client";

import { useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  DownloadIcon,
  ExternalLinkIcon,
  FileIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  Loader2Icon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getBrowserClient } from "@/lib/supabase/browser";
import { ATTACHMENT_BUCKET, MAX_ATTACHMENT_BYTES } from "@/lib/env";
import { formatBytes } from "@/lib/utils";
import type { Attachment, Person } from "@/types/domain";
import type { CardWithRelations } from "@/modules/cards/use-card";
import { deleteAttachment, finalizeAttachmentUpload, getAttachmentUrl, prepareAttachmentUpload } from "./actions";
import { ACCEPT_ATTRIBUTE, isImage, mimeFor } from "./file-types";

function iconFor(a: Attachment) {
  if (isImage(a.file_type)) return FileImageIcon;
  if (a.file_type.includes("spreadsheet") || a.file_type === "text/csv") return FileSpreadsheetIcon;
  if (a.file_type === "application/pdf" || a.file_type.includes("word") || a.file_type === "text/plain") return FileTextIcon;
  return FileIcon;
}

export function AttachmentsSection({
  card,
  canManage,
  peopleById,
  onChanged,
}: {
  card: CardWithRelations;
  canManage: boolean;
  peopleById: Map<string, Person>;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function upload(file: File) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(`${file.name} is larger than 25 MB.`);
      return;
    }
    if (!mimeFor(file.name)) {
      toast.error("That file type isn't allowed. Use PDF, images, Word, Excel, PowerPoint, CSV, TXT or ZIP.");
      return;
    }
    setUploading(file.name);
    try {
      const prep = await prepareAttachmentUpload({ cardId: card.id, fileName: file.name, fileSize: file.size });
      if (!prep.ok) {
        toast.error(prep.error);
        return;
      }
      // Direct upload to the private bucket with the user's own session (Storage RLS applies).
      const { error } = await getBrowserClient()
        .storage.from(ATTACHMENT_BUCKET)
        .upload(prep.data.path, file, { contentType: prep.data.contentType, upsert: false });
      if (error) {
        toast.error("The upload failed. Please try again.");
        return;
      }
      const fin = await finalizeAttachmentUpload({ cardId: card.id, path: prep.data.path, fileName: file.name, fileSize: file.size });
      if (!fin.ok) toast.error(fin.error);
      else toast.success(`${file.name} attached`);
      onChanged();
    } finally {
      setUploading(null);
    }
  }

  async function open(a: Attachment, download: boolean) {
    setBusyId(a.id);
    const res = await getAttachmentUrl({ attachmentId: a.id, download });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    if (download) window.location.assign(res.data.url);
    else window.open(res.data.url, "_blank", "noopener,noreferrer");
  }

  async function remove(a: Attachment) {
    if (!window.confirm(`Delete ${a.file_name}? This can't be undone.`)) return;
    setBusyId(a.id);
    const res = await deleteAttachment({ attachmentId: a.id });
    setBusyId(null);
    if (!res.ok) toast.error(res.error);
    else toast.success("Attachment deleted");
    onChanged();
  }

  return (
    <div className="grid gap-2">
      {card.attachments.length > 0 && (
        <ul className="grid gap-1.5">
          {card.attachments.map((a) => {
            const Icon = iconFor(a);
            return (
              <li key={a.id} className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2">
                <Icon className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => open(a, false)}
                    className="block max-w-full truncate text-left text-sm font-medium hover:text-primary hover:underline"
                  >
                    {a.file_name}
                  </button>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatBytes(a.file_size)} · {peopleById.get(a.uploaded_by)?.full_name ?? "Someone"} ·{" "}
                    {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  {busyId === a.id ? (
                    <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
                  ) : (
                    <>
                      <Button variant="ghost" size="icon-sm" title="Open" aria-label={`Open ${a.file_name}`} onClick={() => open(a, false)}>
                        <ExternalLinkIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Download"
                        aria-label={`Download ${a.file_name}`}
                        onClick={() => open(a, true)}
                      >
                        <DownloadIcon />
                      </Button>
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Delete"
                          aria-label={`Delete ${a.file_name}`}
                          onClick={() => remove(a)}
                        >
                          <Trash2Icon />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!card.attachments.length && !canManage && <p className="text-sm text-muted-foreground">No attachments.</p>}
      {canManage && (
        <div>
          <input
            ref={input}
            type="file"
            className="sr-only"
            accept={ACCEPT_ATTRIBUTE}
            multiple
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              for (const f of files) await upload(f);
            }}
          />
          <Button variant="outline" size="sm" disabled={Boolean(uploading)} onClick={() => input.current?.click()}>
            {uploading ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}
            {uploading ? `Uploading ${uploading}…` : "Attach files"}
          </Button>
          <p className="mt-1 text-xs text-muted-foreground">PDF, images, Word, Excel, PowerPoint, CSV, TXT or ZIP · up to 25 MB</p>
        </div>
      )}
    </div>
  );
}
