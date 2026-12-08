import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { subscribeSafely } from "@/lib/realtime";

/**
 * Reel seen receipts.
 *
 * A reel sent into a conversation arrives as a preview. Only opening it from
 * that message is a view, and a view is stored once per (message, person) in
 * `chat_reel_views` — see 20261208000000_chat_reel_views.sql. The sender reads
 * those rows and shows one quiet "Seen"; the other side writes one row on open.
 * One shared realtime channel keeps every visible receipt current without a
 * subscription per message.
 */

export type ReelScope = "dm" | "group";

const viewsTable = () =>
  (supabase as unknown as { from: (table: string) => any }).from("chat_reel_views");

type ViewRow = { scope: ReelScope; message_id: string; viewer_id: string };

type ViewListener = (scope: ReelScope, messageId: string) => void;
const viewListeners = new Set<ViewListener>();
let viewChannel: ReturnType<typeof supabase.channel> | null = null;

function subscribeToReelViews(listener: ViewListener) {
  viewListeners.add(listener);
  if (!viewChannel) {
    const channel = supabase
      .channel("chat-reel-views")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_reel_views" },
        ({ new: row }) => {
          const view = row as unknown as ViewRow;
          if (!view?.scope || !view.message_id) return;
          viewListeners.forEach((fn) => fn(view.scope, view.message_id));
        },
      );
    subscribeSafely(channel);
    viewChannel = channel;
  }
  return () => {
    viewListeners.delete(listener);
    if (!viewListeners.size && viewChannel) {
      supabase.removeChannel(viewChannel);
      viewChannel = null;
    }
  };
}

export function reelViewsKey(scope: ReelScope, messageId: string) {
  return ["reel-views", scope, messageId] as const;
}

/**
 * Viewer ids for one reel message. `enabled` is false for the recipient (they
 * do not need the list) and for photos, so a quiet chat costs nothing.
 */
export function useReelSeen(scope: ReelScope, messageId: string, enabled: boolean) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: reelViewsKey(scope, messageId),
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await viewsTable()
        .select("viewer_id")
        .eq("scope", scope)
        .eq("message_id", messageId);
      if (error) throw error;
      return ((data ?? []) as Array<{ viewer_id: string }>).map((row) => row.viewer_id);
    },
  });

  useEffect(() => {
    if (!enabled) return;
    return subscribeToReelViews((changedScope, changedId) => {
      if (changedScope !== scope || changedId !== messageId) return;
      void qc.invalidateQueries({ queryKey: reelViewsKey(scope, messageId) });
    });
  }, [enabled, scope, messageId, qc]);

  return query.data ?? [];
}

/** Marks the reel in that message as opened by me. Best-effort, never blocking. */
export async function markReelSeen(scope: ReelScope, messageId: string) {
  const { error } = await viewsTable()
    .upsert(
      { scope, message_id: messageId },
      { onConflict: "scope,message_id,viewer_id", ignoreDuplicates: true },
    );
  // A missing migration simply means no receipts yet; opening the reel still
  // works and the sender sees nothing, which is the honest failure.
  if (error && !/does not exist|schema cache/i.test(error.message ?? "")) {
    console.debug("Reel seen marker failed", error.message);
  }
}
