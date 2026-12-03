"use client";

import { useQuery } from "@tanstack/react-query";
import { getBrowserClient } from "@/lib/supabase/browser";
import type { ActivityEntry, Attachment, CardDetail, Comment } from "@/types/domain";

export interface CardWithRelations extends CardDetail {
  assignee_ids: string[];
  label_ids: string[];
  attachments: Attachment[];
  comments: Comment[];
}

export const cardKey = (id: string) => ["card", id] as const;
export const cardActivityKey = (id: string) => ["card-activity", id] as const;

export function useCard(cardId: string) {
  return useQuery({
    queryKey: cardKey(cardId),
    queryFn: async (): Promise<CardWithRelations | null> => {
      const { data, error } = await getBrowserClient()
        .from("cards")
        .select("*, card_assignees(user_id), card_labels(label_id), attachments(*), comments(*)")
        .eq("id", cardId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { card_assignees, card_labels, attachments, comments, ...card } = data as CardDetail & {
        card_assignees: { user_id: string }[];
        card_labels: { label_id: string }[];
        attachments: Attachment[];
        comments: Comment[];
      };
      return {
        ...card,
        assignee_ids: card_assignees.map((a) => a.user_id),
        label_ids: card_labels.map((l) => l.label_id),
        attachments: [...attachments].sort((a, b) => a.created_at.localeCompare(b.created_at)),
        // Comments appear chronologically (oldest first).
        comments: [...comments].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      };
    },
    staleTime: 5_000,
  });
}

/** History is visible to workspace admins and the board's admins (RLS enforces this too). */
export function useCardActivity(cardId: string, enabled: boolean) {
  return useQuery({
    queryKey: cardActivityKey(cardId),
    enabled,
    queryFn: async (): Promise<ActivityEntry[]> => {
      const { data, error } = await getBrowserClient()
        .from("activity_log")
        .select("id, user_id, board_id, card_id, action_type, action_description, created_at")
        .eq("card_id", cardId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as ActivityEntry[];
    },
  });
}
