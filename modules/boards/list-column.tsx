"use client";

import { useRef, useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CheckCircle2Icon, MoreHorizontalIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { positionAtEnd } from "@/lib/positions";
import { cn } from "@/lib/utils";
import type { BoardList, CardTile, Label, Person } from "@/types/domain";
import { createCard } from "@/modules/cards/actions";
import { CardTileView } from "@/modules/cards/card-tile";
import { createList, deleteList, updateList } from "@/modules/lists/actions";
import { boardKey } from "./board-data";

export function ListColumn({
  list,
  dndId,
  cardIds,
  cardsById,
  labelsById,
  peopleById,
  canManage,
  activeCardId,
  boardId,
  onOpenCard,
}: {
  list: BoardList;
  dndId: string;
  cardIds: string[];
  cardsById: Map<string, CardTile>;
  labelsById: Map<string, Label>;
  peopleById: Map<string, Person>;
  canManage: boolean;
  activeCardId: string | null;
  boardId: string;
  onOpenCard: (id: string) => void;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: dndId,
    data: { type: "list" },
    disabled: !canManage,
  });
  const cards = cardIds.map((id) => cardsById.get(id)).filter((c): c is CardTile => Boolean(c));

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("flex max-h-full w-[17.5rem] shrink-0 flex-col rounded-xl bg-list", isDragging && "opacity-40")}
      aria-label={`List ${list.name}`}
    >
      <ListHeader list={list} count={cards.length} canManage={canManage} boardId={boardId} dragProps={{ ...attributes, ...listeners }} />
      <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
        <ol className="flex min-h-2 flex-col gap-2 overflow-y-auto px-2 pb-1">
          {cards.map((card) => (
            <SortableCard
              key={card.id}
              card={card}
              labelsById={labelsById}
              peopleById={peopleById}
              canManage={canManage}
              isActive={card.id === activeCardId}
              onOpen={() => onOpenCard(card.id)}
            />
          ))}
        </ol>
      </SortableContext>
      {canManage ? <AddCardComposer boardId={boardId} listId={list.id} cards={cards} /> : <div className="h-2" />}
    </section>
  );
}

function SortableCard({
  card,
  labelsById,
  peopleById,
  canManage,
  isActive,
  onOpen,
}: {
  card: CardTile;
  labelsById: Map<string, Label>;
  peopleById: Map<string, Person>;
  canManage: boolean;
  isActive: boolean;
  onOpen: () => void;
}) {
  const { setNodeRef, attributes, listeners, transform, transition } = useSortable({
    id: card.id,
    data: { type: "card", listId: card.list_id },
    disabled: !canManage,
  });
  return (
    <li style={{ transform: CSS.Translate.toString(transform), transition }}>
      <CardTileView
        ref={setNodeRef}
        card={card}
        labelsById={labelsById}
        peopleById={peopleById}
        dragging={isActive}
        {...attributes}
        {...listeners}
        role="button"
        tabIndex={0}
        aria-label={`Open card ${card.title}`}
        onClick={onOpen}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e);
          if (e.key === "Enter" && !e.defaultPrevented) onOpen();
        }}
      />
    </li>
  );
}

function ListHeader({
  list,
  count,
  canManage,
  boardId,
  dragProps,
}: {
  list: BoardList;
  count: number;
  canManage: boolean;
  boardId: string;
  dragProps: React.HTMLAttributes<HTMLElement>;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(list.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [, startTransition] = useTransition();

  function refresh() {
    qc.invalidateQueries({ queryKey: boardKey(boardId) });
  }

  function saveName() {
    setEditing(false);
    const next = name.trim();
    if (!next || next === list.name) {
      setName(list.name);
      return;
    }
    startTransition(async () => {
      const res = await updateList({ listId: list.id, name: next });
      if (!res.ok) {
        toast.error(res.error);
        setName(list.name);
      }
      refresh();
    });
  }

  function toggleDone() {
    startTransition(async () => {
      const res = await updateList({ listId: list.id, isDoneList: !list.is_done_list });
      if (!res.ok) toast.error(res.error);
      else toast.success(list.is_done_list ? "List no longer counts as completed" : "Cards in this list now count as completed");
      refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const res = await deleteList({ listId: list.id });
      if (!res.ok) toast.error(res.error);
      else toast.success("List deleted");
      refresh();
    });
  }

  return (
    <div className="flex items-center gap-1 px-2 pb-2 pt-2.5">
      {editing ? (
        <Input
          autoFocus
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === "Enter") saveName();
            if (e.key === "Escape") {
              setName(list.name);
              setEditing(false);
            }
          }}
          className="h-8 bg-background font-semibold"
        />
      ) : (
        <h2
          {...(canManage ? dragProps : {})}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 px-1.5 py-1 text-sm font-semibold",
            canManage && "cursor-grab active:cursor-grabbing",
          )}
          onDoubleClick={() => canManage && setEditing(true)}
          title={canManage ? "Drag to reorder · double-click to rename" : undefined}
        >
          <span className="truncate">{list.name}</span>
          {list.is_done_list && <CheckCircle2Icon className="size-3.5 shrink-0 text-emerald-600" aria-label="Counts as completed" />}
          <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{count}</span>
        </h2>
      )}
      {canManage && !editing && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`List actions for ${list.name}`}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setEditing(true)}>
              <PencilIcon /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleDone}>
              <CheckCircle2Icon /> {list.is_done_list ? "Stop counting as completed" : "Cards here count as completed"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
              <Trash2Icon /> Delete list
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete “{list.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {count > 0
              ? "This list still has cards. Move or archive them first, then delete the list."
              : "The list will be removed. Archived cards from this list stay in the archive and can be restored to another list."}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {count === 0 && <AlertDialogAction onClick={remove}>Delete list</AlertDialogAction>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AddCardComposer({ boardId, listId, cards }: { boardId: string; listId: string; cards: CardTile[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);

  function submit() {
    const t = title.trim();
    if (!t) return;
    const position = positionAtEnd(cards);
    setTitle("");
    startTransition(async () => {
      const res = await createCard({ boardId, listId, title: t, position });
      if (!res.ok) {
        toast.error(res.error);
        setTitle(t);
      }
      await qc.invalidateQueries({ queryKey: boardKey(boardId) });
      ref.current?.focus();
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="m-2 mt-1 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted-foreground transition hover:bg-black/5 hover:text-foreground dark:hover:bg-white/5"
      >
        <PlusIcon className="size-4" /> Add a card
      </button>
    );
  }

  return (
    <div className="grid gap-2 p-2 pt-1">
      <Textarea
        ref={ref}
        autoFocus
        rows={2}
        value={title}
        maxLength={300}
        placeholder="Enter a title for this card…"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") setOpen(false);
        }}
        className="resize-none bg-background"
      />
      <div className="flex items-center gap-1">
        <Button size="sm" onClick={submit} disabled={pending || !title.trim()}>
          Add card
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => setOpen(false)} aria-label="Cancel">
          <XIcon />
        </Button>
      </div>
    </div>
  );
}

export function AddListComposer({ boardId, lists }: { boardId: string; lists: BoardList[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    const n = name.trim();
    if (!n) return;
    setName("");
    startTransition(async () => {
      const res = await createList({ boardId, name: n, position: positionAtEnd(lists) });
      if (!res.ok) {
        toast.error(res.error);
        setName(n);
      }
      qc.invalidateQueries({ queryKey: boardKey(boardId) });
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-[17.5rem] shrink-0 items-center gap-2 rounded-xl bg-background/60 px-3 py-2.5 text-sm font-medium text-foreground/80 shadow-xs transition hover:bg-background"
      >
        <PlusIcon className="size-4" /> Add a list
      </button>
    );
  }

  return (
    <div className="grid w-[17.5rem] shrink-0 gap-2 rounded-xl bg-list p-2">
      <Input
        autoFocus
        value={name}
        maxLength={100}
        placeholder="List name"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") setOpen(false);
        }}
        className="bg-background"
      />
      <div className="flex items-center gap-1">
        <Button size="sm" onClick={submit} disabled={pending || !name.trim()}>
          Add list
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => setOpen(false)} aria-label="Cancel">
          <XIcon />
        </Button>
      </div>
    </div>
  );
}
