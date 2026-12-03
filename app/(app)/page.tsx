import type { Metadata } from "next";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { BoardTile } from "@/modules/boards/boards-grid";
import { CardLinkList, type CardLink } from "@/modules/home/card-link-list";
import { cn } from "@/lib/utils";
import type { AppNotification, BoardSummary } from "@/types/domain";

export const metadata: Metadata = { title: "Home" };

interface CardRow {
  id: string;
  title: string;
  board_id: string;
  updated_at: string;
  completed_at: string | null;
  board: { name: string } | null;
  list: { name: string } | null;
}

const CARD_FIELDS = "id, title, board_id, updated_at, completed_at, board:boards(name), list:lists(name)";

function toLink(c: CardRow, when: string, completed = false): CardLink {
  return {
    id: c.id,
    title: c.title,
    board_id: c.board_id,
    board_name: c.board?.name ?? "",
    list_name: c.list?.name ?? null,
    when,
    completed,
  };
}

export default async function HomePage() {
  const user = await requirePageUser();
  const supabase = await createClient();

  const [boardsRes, mineRes, recentRes, completedRes, notificationsRes] = await Promise.all([
    supabase.from("board_summaries").select("*").order("updated_at", { ascending: false }).limit(6),
    supabase
      .from("card_assignees")
      .select(`card:cards!inner(${CARD_FIELDS}, is_archived)`)
      .eq("user_id", user.id)
      .eq("card.is_archived", false)
      .is("card.completed_at", null)
      .limit(50),
    supabase.from("cards").select(CARD_FIELDS).eq("is_archived", false).order("updated_at", { ascending: false }).limit(8),
    supabase
      .from("cards")
      .select(CARD_FIELDS)
      .eq("is_archived", false)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(8),
    supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
  ]);

  const myTasks = ((mineRes.data ?? []) as unknown as { card: CardRow }[])
    .map((r) => r.card)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((c) => toLink(c, c.updated_at));
  const recent = ((recentRes.data ?? []) as unknown as CardRow[]).map((c) => toLink(c, c.updated_at, Boolean(c.completed_at)));
  const completed = ((completedRes.data ?? []) as unknown as CardRow[]).map((c) => toLink(c, c.completed_at!, true));
  const notifications = (notificationsRes.data ?? []) as AppNotification[];
  const boards = (boardsRes.data ?? []) as BoardSummary[];
  const firstName = user.full_name.split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
      <PageHeader title={`Hi, ${firstName}`} description="Your tasks and what's been happening across the company." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader title={`My tasks (${myTasks.length})`} description="Open cards assigned to you" />
            <CardLinkList items={myTasks} empty="Nothing assigned to you right now." />
          </Card>
          <Card>
            <CardHeader title="Recently modified cards" />
            <CardLinkList items={recent} empty="No cards yet." />
          </Card>
          <Card>
            <CardHeader title="Recently completed" />
            <CardLinkList
              items={completed}
              empty="No completed tasks yet. Cards count as completed when they reach a list marked as completed."
            />
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Recent notifications</h2>
              <Link href="/notifications" className="text-sm text-primary hover:underline">
                View all
              </Link>
            </div>
            {notifications.length ? (
              <ul className="grid gap-1">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={
                        n.related_card_id && n.related_board_id
                          ? `/boards/${n.related_board_id}?card=${n.related_card_id}`
                          : "/notifications"
                      }
                      className="block rounded-md px-2 py-2 transition hover:bg-muted"
                    >
                      <p className={cn("text-sm", !n.is_read && "font-semibold")}>{n.title}</p>
                      <p className="line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                      <p className="mt-0.5 text-[0.7rem] text-muted-foreground">
                        {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>
            )}
          </Card>
        </div>
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recently updated boards</h2>
          <Link href="/boards" className="text-sm text-primary hover:underline">
            All boards
          </Link>
        </div>
        {boards.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b) => (
              <BoardTile key={b.id} board={b} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No boards yet.</p>
        )}
      </section>
    </main>
  );
}
