"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ArchiveRestoreIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/select";
import type { BoardList } from "@/types/domain";
import { restoreCard } from "./actions";

export interface ArchivedCard {
  id: string;
  title: string;
  list_id: string | null;
  archived_at: string | null;
  archiver: { full_name: string } | null;
}

export function ArchiveList({
  boardId,
  cards,
  lists,
  canManage,
}: {
  boardId: string;
  cards: ArchivedCard[];
  lists: BoardList[];
  canManage: boolean;
}) {
  return (
    <ul className="divide-y rounded-xl border bg-background">
      {cards.map((c) => (
        <ArchivedRow key={c.id} boardId={boardId} card={c} lists={lists} canManage={canManage} />
      ))}
    </ul>
  );
}

function ArchivedRow({ boardId, card, lists, canManage }: { boardId: string; card: ArchivedCard; lists: BoardList[]; canManage: boolean }) {
  const router = useRouter();
  const original = lists.find((l) => l.id === card.list_id);
  const [listId, setListId] = useState(original?.id ?? lists[0]?.id ?? "");
  const [pending, startTransition] = useTransition();

  function restore() {
    startTransition(async () => {
      // The server places the card at the end of the chosen list.
      const res = await restoreCard({ cardId: card.id, listId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Card restored");
      router.refresh();
    });
  }

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <Link href={`/boards/${boardId}?card=${card.id}`} className="font-medium hover:text-primary hover:underline">
          {card.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          Archived {card.archived_at ? formatDistanceToNow(new Date(card.archived_at), { addSuffix: true }) : ""}
          {card.archiver ? ` by ${card.archiver.full_name}` : ""} · {original ? `from ${original.name}` : "original list was deleted"}
        </p>
      </div>
      {canManage &&
        (lists.length ? (
          <div className="flex items-center gap-2">
            <NativeSelect aria-label="Restore to list" value={listId} onChange={(e) => setListId(e.target.value)} className="h-8 w-40">
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
            <Button size="sm" onClick={restore} disabled={pending || !listId}>
              <ArchiveRestoreIcon /> Restore
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Add a list to restore cards.</p>
        ))}
    </li>
  );
}
