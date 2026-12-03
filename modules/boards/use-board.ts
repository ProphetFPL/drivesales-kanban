"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase/browser";
import { useRealtimeTopic, type BoardChangeEvent } from "@/lib/realtime";
import { boardKey, fetchBoardData, fetchPeople, peopleKey, type BoardData, type PersonWithStatus } from "./board-data";

export function useBoard(boardId: string, initialData: BoardData) {
  return useQuery({
    queryKey: boardKey(boardId),
    queryFn: async () => {
      const data = await fetchBoardData(getBrowserClient(), boardId);
      if (!data) throw new Error("BOARD_DELETED");
      return data;
    },
    initialData,
    staleTime: 10_000,
  });
}

export function usePeople(initial: PersonWithStatus[]) {
  return useQuery({
    queryKey: peopleKey,
    queryFn: () => fetchPeople(getBrowserClient()),
    initialData: initial,
    staleTime: 60_000,
  });
}

/**
 * Live updates for an open board. Each database change arrives as one small
 * Broadcast event; we refetch (debounced) so the database stays the single
 * source of truth and bursts of events cause a single refetch.
 */
export function useBoardRealtime(boardId: string, onBoardDeleted: () => void) {
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCards = useRef(new Set<string>());

  const flush = useCallback(() => {
    qc.invalidateQueries({ queryKey: boardKey(boardId) });
    pendingCards.current.forEach((id) => {
      qc.invalidateQueries({ queryKey: ["card", id] });
      qc.invalidateQueries({ queryKey: ["card-activity", id] });
    });
    pendingCards.current.clear();
  }, [qc, boardId]);

  useRealtimeTopic<BoardChangeEvent>(`board:${boardId}`, "change", (e) => {
    if (e.table === "boards" && e.op === "DELETE") {
      onBoardDeleted();
      return;
    }
    if (e.card_id) pendingCards.current.add(e.card_id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 250);
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
}
