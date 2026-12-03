import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveIcon, ArrowLeftIcon } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ArchiveList, type ArchivedCard } from "@/modules/cards/archive-list";
import type { BoardList, BoardPermissions } from "@/types/domain";

export const metadata: Metadata = { title: "Archive" };

export default async function ArchivePage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  await requirePageUser();
  const supabase = await createClient();
  const { data: board } = await supabase.from("boards").select("id, name").eq("id", boardId).maybeSingle();
  if (!board) notFound();

  const [{ data: cards }, { data: lists }, { data: perms }] = await Promise.all([
    supabase
      .from("cards")
      .select("id, title, list_id, position, archived_at, archived_by, archiver:profiles!cards_archived_by_fkey(full_name)")
      .eq("board_id", boardId)
      .eq("is_archived", true)
      .order("archived_at", { ascending: false }),
    supabase.from("lists").select("id, board_id, name, position, is_done_list").eq("board_id", boardId).order("position"),
    supabase.rpc("my_board_permissions", { p_board_id: boardId }),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 lg:p-8">
      <Link href={`/boards/${boardId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Back to board
      </Link>
      <PageHeader title="Archived cards" description={`${board.name} · archived cards keep all their details and can be restored.`} />
      {cards?.length ? (
        <ArchiveList
          boardId={boardId}
          cards={cards as unknown as ArchivedCard[]}
          lists={(lists ?? []) as BoardList[]}
          canManage={Boolean((perms as BoardPermissions | null)?.can_manage)}
        />
      ) : (
        <EmptyState icon={ArchiveIcon} title="Nothing archived" description="Archived cards from this board will appear here." />
      )}
    </main>
  );
}
