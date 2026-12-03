import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { CheckCircle2Icon } from "lucide-react";

export interface CardLink {
  id: string;
  title: string;
  board_id: string;
  board_name: string;
  list_name: string | null;
  when: string;
  completed?: boolean;
}

export function CardLinkList({ items, empty }: { items: CardLink[]; empty: string }) {
  if (!items.length) return <p className="py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            href={`/boards/${c.board_id}?card=${c.id}`}
            className="flex items-start gap-3 rounded-md px-2 py-2.5 transition hover:bg-muted"
          >
            {c.completed && <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{c.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {c.board_name}
                {c.list_name ? ` · ${c.list_name}` : ""}
              </p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(new Date(c.when), { addSuffix: true })}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
