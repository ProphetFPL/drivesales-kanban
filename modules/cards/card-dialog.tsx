"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  AlignLeftIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckCircle2Icon,
  HistoryIcon,
  MessageSquareIcon,
  PaperclipIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PeoplePicker } from "@/components/people-picker";
import { labelClass } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Label, Profile, TiptapDoc } from "@/types/domain";
import { boardKey, type BoardData, type PersonWithStatus } from "@/modules/boards/board-data";
import { archiveCard, moveCard, restoreCard, setCardAssignee, setCardLabel, updateCard } from "./actions";
import { cardActivityKey, cardKey, useCard, useCardActivity, type CardWithRelations } from "./use-card";
import { DescriptionEditor, DescriptionView } from "./description-editor";
import { AttachmentsSection } from "@/modules/attachments/attachments-section";
import { CommentsSection } from "@/modules/comments/comments-section";
import { LabelPicker } from "@/modules/labels/label-picker";

export function CardDialog({
  cardId,
  board,
  people,
  user,
  canManage,
  onClose,
}: {
  cardId: string;
  board: BoardData;
  people: PersonWithStatus[];
  user: Profile;
  canManage: boolean;
  onClose: () => void;
}) {
  const { data: card, isLoading, isError } = useCard(cardId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-3xl gap-0 p-0 sm:max-h-[90vh]"
        aria-describedby={undefined}
        // Focus the window itself rather than jumping into the title field.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        {isLoading ? (
          <div className="grid gap-3 p-6">
            <DialogTitle className="sr-only">Loading card</DialogTitle>
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : isError || !card || card.board_id !== board.board.id ? (
          <div className="p-8 text-center">
            <DialogTitle>Card not found</DialogTitle>
            <DialogDescription className="mt-1">This card doesn&apos;t exist on this board anymore.</DialogDescription>
          </div>
        ) : (
          <CardBody card={card} board={board} people={people} user={user} canManage={canManage} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CardBody({
  card,
  board,
  people,
  user,
  canManage,
}: {
  card: CardWithRelations;
  board: BoardData;
  people: PersonWithStatus[];
  user: Profile;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [pending, startTransition] = useTransition();
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const labelsById = useMemo(() => new Map<string, Label>(board.labels.map((l) => [l.id, l])), [board.labels]);
  const list = board.lists.find((l) => l.id === card.list_id);

  function refresh() {
    qc.invalidateQueries({ queryKey: cardKey(card.id) });
    qc.invalidateQueries({ queryKey: cardActivityKey(card.id) });
    qc.invalidateQueries({ queryKey: boardKey(board.board.id) });
  }

  function run<T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, success?: string) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else if (success) toast.success(success);
      refresh();
    });
  }

  const assignees = card.assignee_ids.map((id) => peopleById.get(id)).filter((p): p is PersonWithStatus => Boolean(p));
  const labels = card.label_ids.map((id) => labelsById.get(id)).filter((l): l is Label => Boolean(l));
  const activePeople = people.filter((p) => p.is_active);

  return (
    <div className="grid md:grid-cols-[1fr_13rem]">
      <div className="grid min-w-0 content-start gap-6 p-5 sm:p-6">
        {/* Title and location */}
        <div className="grid gap-1 pr-8">
          <TitleField card={card} canManage={canManage} onSaved={refresh} />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {card.is_archived ? (
              <Badge variant="warning">
                <ArchiveIcon className="size-3" /> Archived
              </Badge>
            ) : (
              <span>
                in list <span className="font-medium text-foreground">{list?.name ?? "—"}</span>
              </span>
            )}
            {card.completed_at && !card.is_archived && (
              <Badge variant="success">
                <CheckCircle2Icon className="size-3" /> Completed
              </Badge>
            )}
            <span>· on {board.board.name}</span>
          </p>
        </div>

        {/* Assignees and labels */}
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <Section icon={UsersIcon} title="Assigned">
            <div className="flex flex-wrap items-center gap-1.5">
              {assignees.map((p) => (
                <span key={p.id} className="flex items-center gap-1.5 rounded-full bg-muted py-0.5 pl-0.5 pr-2.5 text-sm">
                  <UserAvatar person={p} className="size-6 text-[0.6rem] ring-0" />
                  {p.full_name}
                  {!p.is_active && <span className="text-xs text-muted-foreground">(inactive)</span>}
                </span>
              ))}
              {!assignees.length && !canManage && <span className="text-sm text-muted-foreground">Nobody yet</span>}
              {canManage && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" disabled={pending}>
                      {assignees.length ? "Change" : "Assign employees"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent>
                    <PeoplePicker
                      people={activePeople}
                      selected={card.assignee_ids}
                      disabled={pending}
                      onToggle={(userId, next) => run(() => setCardAssignee({ cardId: card.id, userId, assigned: next }))}
                    />
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </Section>

          <Section icon={TagIcon} title="Labels">
            <div className="flex flex-wrap items-center gap-1.5">
              {labels.map((l) => (
                <span
                  key={l.id}
                  title={l.description ?? undefined}
                  className={cn("rounded px-2 py-1 text-xs font-semibold", labelClass(l.color))}
                >
                  {l.name}
                </span>
              ))}
              {!labels.length && !canManage && <span className="text-sm text-muted-foreground">No labels</span>}
              {canManage && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" disabled={pending}>
                      {labels.length ? "Edit" : "Add labels"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent>
                    <LabelPicker
                      boardId={board.board.id}
                      labels={board.labels}
                      selected={card.label_ids}
                      onToggle={(labelId, on) => run(() => setCardLabel({ cardId: card.id, labelId, on }))}
                    />
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </Section>
        </div>

        <DescriptionSection card={card} canManage={canManage} onSaved={refresh} />

        <Section icon={PaperclipIcon} title="Attachments">
          <AttachmentsSection card={card} canManage={canManage} peopleById={peopleById} onChanged={refresh} />
        </Section>

        <Section icon={MessageSquareIcon} title="Comments">
          <CommentsSection card={card} user={user} peopleById={peopleById} onChanged={refresh} />
        </Section>

        {canManage && <HistorySection cardId={card.id} peopleById={peopleById} />}
      </div>

      {/* Side column: actions */}
      <aside className="grid content-start gap-4 border-t bg-muted/40 p-5 md:border-l md:border-t-0">
        {canManage ? (
          <>
            {!card.is_archived && (
              <div className="grid gap-1.5">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Move to list</p>
                <NativeSelect
                  aria-label="Move to list"
                  value={card.list_id ?? ""}
                  disabled={pending}
                  onChange={(e) => {
                    const listId = e.target.value;
                    run(() => moveCard({ cardId: card.id, listId }), "Card moved");
                  }}
                >
                  {board.lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            {card.is_archived ? (
              <RestoreControl
                card={card}
                board={board}
                pending={pending}
                onRestore={(listId) => run(() => restoreCard({ cardId: card.id, listId }), "Card restored")}
              />
            ) : (
              <Button variant="outline" disabled={pending} onClick={() => run(() => archiveCard({ cardId: card.id }), "Card archived")}>
                <ArchiveIcon /> Archive card
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Archived cards keep their description, people, labels, files and comments, and can be restored from the{" "}
              <Link className="text-primary hover:underline" href={`/boards/${board.board.id}/archive`}>
                archive
              </Link>
              .
            </p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            You can read this card and join the discussion. Board administrators manage its details.
          </p>
        )}
        <div className="grid gap-0.5 border-t pt-3 text-xs text-muted-foreground">
          <p>Created {formatDistanceToNow(new Date(card.created_at), { addSuffix: true })}</p>
          <p>by {peopleById.get(card.created_by)?.full_name ?? "unknown"}</p>
          <p>Updated {formatDistanceToNow(new Date(card.updated_at), { addSuffix: true })}</p>
        </div>
      </aside>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof UsersIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="grid min-w-0 gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 text-muted-foreground" /> {title}
      </h3>
      {children}
    </section>
  );
}

function TitleField({ card, canManage, onSaved }: { card: CardWithRelations; canManage: boolean; onSaved: () => void }) {
  const [value, setValue] = useState(card.title);
  const [pending, startTransition] = useTransition();

  if (!canManage) {
    return <DialogTitle className="break-words text-xl">{card.title}</DialogTitle>;
  }

  function save() {
    const next = value.trim();
    if (!next) {
      setValue(card.title);
      return;
    }
    if (next === card.title) return;
    startTransition(async () => {
      const res = await updateCard({ cardId: card.id, title: next });
      if (!res.ok) {
        toast.error(res.error);
        setValue(card.title);
      }
      onSaved();
    });
  }

  return (
    <>
      <DialogTitle className="sr-only">{card.title}</DialogTitle>
      <Textarea
        aria-label="Card title"
        value={value}
        rows={1}
        maxLength={300}
        disabled={pending}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLTextAreaElement).blur();
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            setValue(card.title);
          }
        }}
        className="field-sizing-content min-h-0 resize-none border-transparent px-1 py-0.5 text-xl font-semibold shadow-none hover:border-input focus-visible:border-ring"
      />
    </>
  );
}

function DescriptionSection({ card, canManage, onSaved }: { card: CardWithRelations; canManage: boolean; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const empty = !card.description;

  function save(doc: TiptapDoc | null) {
    startTransition(async () => {
      const res = await updateCard({ cardId: card.id, description: doc });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setEditing(false);
      onSaved();
    });
  }

  return (
    <Section icon={AlignLeftIcon} title="Description">
      {editing ? (
        <DescriptionEditor doc={card.description} saving={pending} onSave={save} onCancel={() => setEditing(false)} />
      ) : empty ? (
        canManage ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg bg-muted px-3 py-3 text-left text-sm text-muted-foreground transition hover:bg-muted/70"
          >
            Add instructions, details or context…
          </button>
        ) : (
          <p className="text-sm text-muted-foreground">No description.</p>
        )
      ) : (
        <div className="grid gap-2">
          <DescriptionView doc={card.description} />
          {canManage && (
            <div>
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                Edit description
              </Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

function RestoreControl({
  card,
  board,
  pending,
  onRestore,
}: {
  card: CardWithRelations;
  board: BoardData;
  pending: boolean;
  onRestore: (listId: string) => void;
}) {
  const originalExists = card.list_id && board.lists.some((l) => l.id === card.list_id);
  const [listId, setListId] = useState(originalExists ? card.list_id! : (board.lists[0]?.id ?? ""));
  if (!board.lists.length) {
    return <p className="text-sm text-muted-foreground">Add a list to this board before restoring the card.</p>;
  }
  return (
    <div className="grid gap-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Restore to</p>
      <NativeSelect aria-label="Restore to list" value={listId} onChange={(e) => setListId(e.target.value)} disabled={pending}>
        {board.lists.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
            {l.id === card.list_id ? " (original)" : ""}
          </option>
        ))}
      </NativeSelect>
      <Button disabled={pending || !listId} onClick={() => onRestore(listId)}>
        <ArchiveRestoreIcon /> Restore card
      </Button>
    </div>
  );
}

function HistorySection({ cardId, peopleById }: { cardId: string; peopleById: Map<string, PersonWithStatus> }) {
  const [open, setOpen] = useState(false);
  const { data = [], isLoading } = useCardActivity(cardId, open);
  return (
    <Section icon={HistoryIcon} title="History">
      {!open ? (
        <div>
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            Show history
          </Button>
        </div>
      ) : isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <ol className="grid gap-2">
          {data.map((a) => (
            <li key={a.id} className="flex items-start gap-2 text-sm">
              <UserAvatar person={a.user_id ? peopleById.get(a.user_id) : undefined} className="mt-0.5 size-5 text-[0.55rem] ring-0" />
              <p className="min-w-0">
                <span className="font-medium">{a.user_id ? (peopleById.get(a.user_id)?.full_name ?? "Someone") : "System"}</span>{" "}
                {a.action_description}
                <span className="ml-1.5 text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                </span>
              </p>
            </li>
          ))}
          {!data.length && <li className="text-sm text-muted-foreground">No history yet.</li>}
        </ol>
      )}
    </Section>
  );
}
