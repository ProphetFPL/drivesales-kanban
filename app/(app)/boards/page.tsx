import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { BoardsGrid } from "@/modules/boards/boards-grid";
import { CreateBoardDialog } from "@/modules/boards/create-board-dialog";
import type { BoardSummary, Person, Template } from "@/types/domain";

export const metadata: Metadata = { title: "All Boards" };

export default async function BoardsPage() {
  const user = await requirePageUser();
  const supabase = await createClient();
  const isAdmin = user.role === "workspace_admin";

  const [{ data: boards }, templatesRes, peopleRes] = await Promise.all([
    supabase.from("board_summaries").select("*").order("name"),
    isAdmin
      ? supabase.from("board_templates").select("id, name, description, template_lists(id, name, position, is_done_list)").order("name")
      : Promise.resolve({ data: [] }),
    isAdmin
      ? supabase.from("profiles").select("id, full_name, avatar_url").eq("is_active", true).order("full_name")
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="All Boards"
        description="Every board in the company. Everyone can open any board."
        actions={
          isAdmin ? (
            <CreateBoardDialog templates={(templatesRes.data ?? []) as Template[]} people={(peopleRes.data ?? []) as Person[]} />
          ) : null
        }
      />
      <BoardsGrid boards={(boards ?? []) as BoardSummary[]} />
    </main>
  );
}
