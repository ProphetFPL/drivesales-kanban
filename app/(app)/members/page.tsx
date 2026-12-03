import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { MembersTable, type MemberRow } from "@/modules/members/members-table";
import { AddEmployeeDialog } from "@/modules/members/add-employee-dialog";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage() {
  const user = await requirePageUser();
  const supabase = await createClient();
  const isAdmin = user.role === "workspace_admin";

  const [{ data: profiles }, { data: boardAdmins }, { data: ws }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, avatar_url, role, is_active, created_at").order("full_name"),
    supabase.from("board_admins").select("user_id, board:boards(id, name)"),
    supabase.from("workspace").select("allowed_email_domain").maybeSingle(),
  ]);

  const boardsByUser = new Map<string, { id: string; name: string }[]>();
  for (const row of (boardAdmins ?? []) as unknown as { user_id: string; board: { id: string; name: string } | null }[]) {
    if (!row.board) continue;
    boardsByUser.set(row.user_id, [...(boardsByUser.get(row.user_id) ?? []), row.board]);
  }
  const members: MemberRow[] = (profiles ?? []).map((p) => ({
    ...(p as Omit<MemberRow, "boards">),
    boards: boardsByUser.get(p.id as string) ?? [],
  }));

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Members"
        description={`${members.filter((m) => m.is_active).length} active employees`}
        actions={isAdmin ? <AddEmployeeDialog domain={(ws?.allowed_email_domain as string | null) ?? null} /> : null}
      />
      <MembersTable members={members} isAdmin={isAdmin} currentUserId={user.id} />
    </main>
  );
}
