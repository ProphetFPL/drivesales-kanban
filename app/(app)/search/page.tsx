import type { Metadata } from "next";
import Link from "next/link";
import { LayoutGridIcon, SearchIcon, SquareKanbanIcon } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Search" };

interface SearchHit {
  kind: "board" | "card";
  id: string;
  title: string;
  snippet: string;
  matched_on: "name" | "title" | "description" | "assignee" | "label";
  board_id: string;
  board_name: string;
  list_id: string | null;
  list_name: string | null;
  updated_at: string;
}

const MATCH_LABEL: Record<SearchHit["matched_on"], string> = {
  name: "Board name",
  title: "Task name",
  description: "Description",
  assignee: "Assigned employee",
  label: "Label",
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePageUser();
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 100);
  let hits: SearchHit[] = [];
  let failed = false;
  if (query.length >= 2) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("search_workspace", { p_query: query, p_limit: 60 });
    failed = Boolean(error);
    hits = (data ?? []) as SearchHit[];
  }
  const boards = hits.filter((h) => h.kind === "board");
  const cards = hits.filter((h) => h.kind === "card");

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Search" description="Boards, task names and descriptions, employees and labels across every board." />
      <form action="/search" className="mb-6 flex gap-2" role="search">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={query}
            placeholder="Search…"
            className="h-10 pl-9"
            autoFocus
            aria-label="Search"
            minLength={2}
            maxLength={100}
          />
        </div>
        <Button type="submit" size="lg">
          Search
        </Button>
      </form>

      {failed && <p className="mb-4 text-sm text-destructive">Search didn&apos;t work just now. Please try again.</p>}

      {query.length < 2 ? (
        <EmptyState
          icon={SearchIcon}
          title="Type at least 2 characters"
          description="Try a board name, a task, a colleague's name or a label."
        />
      ) : !hits.length && !failed ? (
        <EmptyState icon={SearchIcon} title={`No results for “${query}”`} description="Archived cards aren't included in search." />
      ) : (
        <div className="grid gap-6">
          {boards.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Boards</h2>
              <ul className="divide-y rounded-xl border bg-background">
                {boards.map((b) => (
                  <li key={b.id}>
                    <Link href={`/boards/${b.board_id}`} className="flex items-center gap-3 p-3 transition hover:bg-muted">
                      <LayoutGridIcon className="size-4 text-muted-foreground" />
                      <span className="font-medium">{b.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {cards.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Cards ({cards.length})</h2>
              <ul className="divide-y rounded-xl border bg-background">
                {cards.map((c) => (
                  <li key={c.id}>
                    <Link href={`/boards/${c.board_id}?card=${c.id}`} className="flex items-start gap-3 p-3 transition hover:bg-muted">
                      <SquareKanbanIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{c.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.board_name} · {c.list_name}
                        </p>
                        {c.matched_on === "description" && c.snippet && (
                          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.snippet}</p>
                        )}
                      </div>
                      <Badge variant="muted">{MATCH_LABEL[c.matched_on]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
