"use client";

import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getBrowserClient } from "@/lib/supabase/browser";

export interface BoardChangeEvent {
  table: string;
  op: "INSERT" | "UPDATE" | "DELETE";
  id: string | null;
  card_id: string | null;
  list_id: string | null;
  actor: string | null;
}

/**
 * Subscribes to one private Realtime topic for as long as the component is
 * mounted, and removes the channel on unmount (no leaked subscriptions).
 * Events are authorized by RLS on realtime.messages.
 */
export function useRealtimeTopic<T>(topic: string | null, event: string, onEvent: (payload: T) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });

  useEffect(() => {
    if (!topic) return;
    const supabase = getBrowserClient();
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    (async () => {
      await supabase.realtime.setAuth(); // sends the user's JWT for private channels
      if (cancelled) return;
      channel = supabase
        .channel(topic, { config: { private: true } })
        .on("broadcast", { event }, (msg) => handler.current(msg.payload as T))
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [topic, event]);
}
