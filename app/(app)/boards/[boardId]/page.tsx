import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchBoardData, fetchPeople } from "@/modules/boards/board-data";
import { BoardView } from "@/modules/boards/board-view";

type Props = { params: Promise<{ boardId: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { boardId } = await params;
  if (!UUID.test(boardId)) return { title: "Board" };
  const supabase = await createClient();
  const { data } = await supabase.from("boards").select("name").eq("id", boardId).maybeSingle();
  return { title: data?.name ?? "Board" };
}

export default async function BoardPage({ params }: Props) {
  const { boardId } = await params;
  if (!UUID.test(boardId)) notFound();
  const user = await requirePageUser();
  const supabase = await createClient();
  const [data, people] = await Promise.all([fetchBoardData(supabase, boardId), fetchPeople(supabase)]);
  if (!data) notFound();

  return (
    <Suspense>
      <BoardView boardId={boardId} initialData={data} initialPeople={people} user={user} />
    </Suspense>
  );
}
