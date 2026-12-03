import type { SupabaseClient } from "@supabase/supabase-js";
import type { Board, BoardList, BoardPermissions, CardTile, Label, Person } from "@/types/domain";
import { comparePositions } from "@/lib/utils";

export interface BoardData {
  board: Board;
  lists: BoardList[];
  cards: CardTile[];
  labels: Label[];
  permissions: BoardPermissions;
}

interface CardRow {
  id: string;
  board_id: string;
  list_id: string;
  title: string;
  position: string;
  description_text: string;
  completed_at: string | null;
  card_assignees: { user_id: string }[];
  card_labels: { label_id: string }[];
  comments: { count: number }[];
  attachments: { count: number }[];
}

export const boardKey = (boardId: string) => ["board", boardId] as const;

/** Loads everything the Kanban view needs. Works with the server or browser client (RLS applies either way). */
export async function fetchBoardData(supabase: SupabaseClient, boardId: string): Promise<BoardData | null> {
  const [boardRes, listsRes, cardsRes, labelsRes, permsRes] = await Promise.all([
    supabase.from("boards").select("*").eq("id", boardId).maybeSingle<Board>(),
    supabase.from("lists").select("id, board_id, name, position, is_done_list").eq("board_id", boardId).order("position"),
    supabase
      .from("cards")
      .select(
        "id, board_id, list_id, title, position, description_text, completed_at, card_assignees(user_id), card_labels(label_id), comments(count), attachments(count)",
      )
      .eq("board_id", boardId)
      .eq("is_archived", false)
      .order("position"),
    supabase.from("labels").select("id, board_id, name, color, description").eq("board_id", boardId).order("name"),
    supabase.rpc("my_board_permissions", { p_board_id: boardId }),
  ]);

  if (boardRes.error) throw boardRes.error;
  if (!boardRes.data) return null;
  if (listsRes.error) throw listsRes.error;
  if (cardsRes.error) throw cardsRes.error;
  if (labelsRes.error) throw labelsRes.error;

  const cards: CardTile[] = ((cardsRes.data ?? []) as CardRow[]).map((c) => ({
    id: c.id,
    board_id: c.board_id,
    list_id: c.list_id,
    title: c.title,
    position: c.position,
    has_description: c.description_text.trim().length > 0,
    completed_at: c.completed_at,
    assignee_ids: c.card_assignees.map((a) => a.user_id),
    label_ids: c.card_labels.map((l) => l.label_id),
    comment_count: c.comments[0]?.count ?? 0,
    attachment_count: c.attachments[0]?.count ?? 0,
  }));

  return {
    board: boardRes.data,
    lists: ((listsRes.data ?? []) as BoardList[]).sort((a, b) => comparePositions(a.position, b.position)),
    cards: cards.sort((a, b) => comparePositions(a.position, b.position)),
    labels: (labelsRes.data ?? []) as Label[],
    permissions: (permsRes.data as BoardPermissions | null) ?? { is_workspace_admin: false, is_board_admin: false, can_manage: false },
  };
}

export const peopleKey = ["people"] as const;

export interface PersonWithStatus extends Person {
  email: string;
  is_active: boolean;
}

/** All employees (inactive ones are still needed to display past assignees/authors). */
export async function fetchPeople(supabase: SupabaseClient): Promise<PersonWithStatus[]> {
  const { data, error } = await supabase.from("profiles").select("id, full_name, avatar_url, email, is_active").order("full_name");
  if (error) throw error;
  return (data ?? []) as PersonWithStatus[];
}
