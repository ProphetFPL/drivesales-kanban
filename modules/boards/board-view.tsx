"use client";

import Link from "next/link";
import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArchiveIcon, EyeIcon, SettingsIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AvatarStack } from "@/components/ui/avatar";
import { can } from "@/lib/permissions";
import { getBrowserClient } from "@/lib/supabase/browser";
import type { Profile } from "@/types/domain";
import type { BoardData, PersonWithStatus } from "./board-data";
import { useBoard, useBoardRealtime, usePeople } from "./use-board";
import { KanbanBoard } from "./kanban-board";
import { CardDialog } from "@/modules/cards/card-dialog";

export function BoardView({
  boardId,
  initialData,
  initialPeople,
  user,
}: {
  boardId: string;
  initialData: BoardData;
  initialPeople: PersonWithStatus[];
  user: Profile;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data } = useBoard(boardId, initialData);
  const { data: people } = usePeople(initialPeople);

  useBoardRealtime(boardId, () => {
    toast.info("This board was deleted.");
    router.push("/boards");
  });

  const openCardId = searchParams.get("card");
  const setOpenCard = useCallback(
    (cardId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (cardId) params.set("card", cardId);
      else params.delete("card");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const canManage = can(user, data.permissions, "edit_cards");

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-board">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-background/80 px-4 py-3 backdrop-blur sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold sm:text-xl">{data.board.name}</h1>
            {!canManage && (
              <Badge variant="muted" title="You can view this board and comment on cards">
                <EyeIcon className="size-3" /> View only
              </Badge>
            )}
          </div>
          {data.board.description && <p className="line-clamp-1 text-sm text-muted-foreground">{data.board.description}</p>}
        </div>
        <BoardAdmins boardId={boardId} peopleById={peopleById} />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/boards/${boardId}/archive`}>
              <ArchiveIcon /> Archive
            </Link>
          </Button>
          {canManage && (
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/boards/${boardId}/settings`}>
                <SettingsIcon /> Board settings
              </Link>
            </Button>
          )}
        </div>
      </header>

      <KanbanBoard data={data} peopleById={peopleById} canManage={canManage} onOpenCard={setOpenCard} />

      {openCardId && (
        <CardDialog
          key={openCardId}
          cardId={openCardId}
          board={data}
          people={people}
          user={user}
          canManage={canManage}
          onClose={() => setOpenCard(null)}
        />
      )}
    </div>
  );
}

function BoardAdmins({ boardId, peopleById }: { boardId: string; peopleById: Map<string, PersonWithStatus> }) {
  const { data: adminIds = [] } = useQuery({
    queryKey: ["board-admins", boardId],
    queryFn: async () => {
      const { data, error } = await getBrowserClient().from("board_admins").select("user_id").eq("board_id", boardId);
      if (error) throw error;
      return (data ?? []).map((r: { user_id: string }) => r.user_id);
    },
    staleTime: 60_000,
  });
  const admins = adminIds.map((id) => peopleById.get(id)).filter((p): p is PersonWithStatus => Boolean(p));
  if (!admins.length) return null;
  return (
    <div className="hidden items-center gap-2 md:flex" title="Board administrators">
      <span className="text-xs text-muted-foreground">Admins</span>
      <AvatarStack people={admins} size="size-7" />
    </div>
  );
}
