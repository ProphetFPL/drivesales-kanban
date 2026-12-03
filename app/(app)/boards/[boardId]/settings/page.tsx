import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, LockIcon } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { BoardDetailsForm, BoardAdminsManager, DeleteBoardSection } from "@/modules/boards/board-settings";
import { LabelsManager } from "@/modules/labels/labels-manager";
import type { Board, BoardPermissions, Label, Person } from "@/types/domain";

export const metadata: Metadata = { title: "Board settings" };

export default async function BoardSettingsPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  const user = await requirePageUser();
  const supabase = await createClient();
  const { data: board } = await supabase.from("boards").select("*").eq("id", boardId).maybeSingle<Board>();
  if (!board) notFound();

  const [{ data: perms }, { data: labels }, { data: admins }, { data: people }] = await Promise.all([
    supabase.rpc("my_board_permissions", { p_board_id: boardId }),
    supabase.from("labels").select("id, board_id, name, color, description").eq("board_id", boardId).order("name"),
    supabase.from("board_admins").select("user_id").eq("board_id", boardId),
    supabase.from("profiles").select("id, full_name, avatar_url").eq("is_active", true).order("full_name"),
  ]);
  const permissions = perms as BoardPermissions;
  const isWsAdmin = user.role === "workspace_admin";

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 lg:p-8">
      <Link href={`/boards/${boardId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Back to board
      </Link>
      <PageHeader title="Board settings" description={board.name} />
      {!permissions?.can_manage ? (
        <EmptyState
          icon={LockIcon}
          title="Only administrators of this board can change its settings"
          description="You can still view the board and comment on cards."
        />
      ) : (
        <div className="grid gap-6">
          <BoardDetailsForm board={board} />
          <BoardAdminsManager
            boardId={boardId}
            adminIds={(admins ?? []).map((a: { user_id: string }) => a.user_id)}
            people={(people ?? []) as Person[]}
            canEdit={isWsAdmin}
          />
          <LabelsManager boardId={boardId} labels={(labels ?? []) as Label[]} />
          {isWsAdmin && <DeleteBoardSection boardId={boardId} boardName={board.name} />}
        </div>
      )}
    </main>
  );
}
