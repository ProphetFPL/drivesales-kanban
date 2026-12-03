"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { LayoutGridIcon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AvatarStack } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import type { BoardSummary } from "@/types/domain";

const ACCENTS = [
  "from-blue-500 to-indigo-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
  "from-violet-500 to-fuchsia-500",
  "from-sky-500 to-cyan-500",
  "from-rose-500 to-pink-500",
];

function accentFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return ACCENTS[h % ACCENTS.length];
}

export function BoardTile({ board }: { board: BoardSummary }) {
  return (
    <Link
      href={`/boards/${board.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-background shadow-xs transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className={`h-2 bg-gradient-to-r ${accentFor(board.id)}`} />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="line-clamp-2 font-semibold group-hover:text-primary">{board.name}</h2>
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground" title="Active cards">
            {board.active_card_count} {board.active_card_count === 1 ? "card" : "cards"}
          </span>
        </div>
        {board.description && <p className="line-clamp-2 text-sm text-muted-foreground">{board.description}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="min-w-0">
            <p className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">Board admins</p>
            {board.admins.length ? (
              <AvatarStack people={board.admins} size="size-6" />
            ) : (
              <p className="text-xs text-muted-foreground">Workspace admins</p>
            )}
          </div>
          <div className="text-right text-xs text-muted-foreground">
            <p>Updated {formatDistanceToNow(new Date(board.updated_at), { addSuffix: true })}</p>
            <p>Created {new Date(board.created_at).toLocaleDateString()}</p>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function BoardsGrid({ boards }: { boards: BoardSummary[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? boards.filter((b) => b.name.toLowerCase().includes(needle) || b.description?.toLowerCase().includes(needle)) : boards;
  }, [boards, q]);

  if (!boards.length) {
    return <EmptyState icon={LayoutGridIcon} title="No boards yet" description="A workspace administrator can create the first board." />;
  }

  return (
    <div className="grid gap-4">
      <div className="relative max-w-sm">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a board" className="pl-9" aria-label="Find a board" />
      </div>
      {filtered.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => (
            <BoardTile key={b.id} board={b} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No boards match “{q}”.</p>
      )}
    </div>
  );
}
