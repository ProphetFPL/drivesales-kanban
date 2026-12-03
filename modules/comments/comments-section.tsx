"use client";

import { useState, useTransition } from "react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/avatar";
import type { Comment, Person, Profile } from "@/types/domain";
import type { CardWithRelations } from "@/modules/cards/use-card";
import { addComment, deleteComment, editComment } from "./actions";

export function CommentsSection({
  card,
  user,
  peopleById,
  onChanged,
}: {
  card: CardWithRelations;
  user: Profile;
  peopleById: Map<string, Person>;
  onChanged: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [pending, startTransition] = useTransition();

  function post() {
    const content = draft.trim();
    if (!content) return;
    startTransition(async () => {
      const res = await addComment({ cardId: card.id, content });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDraft("");
      onChanged();
    });
  }

  return (
    <div className="grid gap-4">
      <ol className="grid gap-4">
        {card.comments.map((c) => (
          <CommentItem key={c.id} comment={c} author={peopleById.get(c.user_id)} isMine={c.user_id === user.id} onChanged={onChanged} />
        ))}
        {!card.comments.length && <li className="text-sm text-muted-foreground">No comments yet. Start the discussion.</li>}
      </ol>

      <div className="flex gap-3">
        <UserAvatar person={user} className="size-8 text-xs ring-0" />
        <div className="grid flex-1 gap-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a comment…"
            rows={2}
            maxLength={5000}
            aria-label="Write a comment"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post();
            }}
          />
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={post} disabled={pending || !draft.trim()}>
              {pending ? "Posting…" : "Comment"}
            </Button>
            <span className="text-xs text-muted-foreground">Ctrl/⌘ + Enter to post</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CommentItem({
  comment,
  author,
  isMine,
  onChanged,
}: {
  comment: Comment;
  author: Person | undefined;
  isMine: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(comment.content);
  const [pending, startTransition] = useTransition();
  const edited = new Date(comment.updated_at).getTime() - new Date(comment.created_at).getTime() > 1000;

  function save() {
    startTransition(async () => {
      const res = await editComment({ commentId: comment.id, content: value });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setEditing(false);
      onChanged();
    });
  }

  function remove() {
    if (!window.confirm("Delete this comment?")) return;
    startTransition(async () => {
      const res = await deleteComment({ commentId: comment.id });
      if (!res.ok) toast.error(res.error);
      onChanged();
    });
  }

  return (
    <li className="flex gap-3">
      <UserAvatar person={author} className="size-8 text-xs ring-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-semibold">{author?.full_name ?? "Former employee"}</span>
          <time
            className="ml-2 text-xs text-muted-foreground"
            dateTime={comment.created_at}
            title={new Date(comment.created_at).toLocaleString()}
          >
            {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
          </time>
          {edited && <span className="ml-1 text-xs text-muted-foreground">(edited)</span>}
        </p>
        {editing ? (
          <div className="mt-1 grid gap-2">
            <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={2} maxLength={5000} autoFocus />
            <div className="flex gap-2">
              <Button size="sm" onClick={save} disabled={pending || !value.trim()}>
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setValue(comment.content);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-muted/60 px-3 py-2 text-sm">{comment.content}</div>
        )}
        {isMine && !editing && (
          <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
            <button type="button" className="hover:text-foreground hover:underline" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button type="button" className="hover:text-destructive hover:underline" onClick={remove} disabled={pending}>
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
