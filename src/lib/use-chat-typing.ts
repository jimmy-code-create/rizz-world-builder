import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { activeTypers, TYPING_EXPIRES_MS, TYPING_KEEPALIVE_MS } from "@/lib/chat-typing-model.mjs";

type Typer = { id: string; expiresAt: number };

/** Private membership-authorized topics carry activity only, never draft text. */
export function useChatTyping(topic: string | null, userId: string | null, memberIds: readonly string[]) {
  const [typers, setTypers] = useState<Typer[]>([]);
  const membersRef = useRef(memberIds);
  membersRef.current = memberIds;
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastSent = useRef(0);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);

  const updateTyping = useCallback((active: boolean) => {
    const channel = channelRef.current;
    if (!channel || !userId) return;
    if (stopTimer.current) clearTimeout(stopTimer.current);
    if (!active && !activeRef.current) return;
    const now = Date.now();
    if (!active || now - lastSent.current >= TYPING_KEEPALIVE_MS) {
      void channel.send({ type: "broadcast", event: "typing", payload: { user_id: userId, active } });
      lastSent.current = now;
    }
    activeRef.current = active;
    if (active) {
      stopTimer.current = setTimeout(() => {
        activeRef.current = false;
        void channel.send({ type: "broadcast", event: "typing", payload: { user_id: userId, active: false } });
      }, 2500);
    }
  }, [userId]);

  useEffect(() => {
    setTypers([]);
    lastSent.current = 0;
    activeRef.current = false;
    if (!topic || !userId) return;
    let mounted = true;
    const channel = supabase.channel(topic, { config: { private: true } });
    channel.on("broadcast", { event: "typing" }, ({ payload }) => {
      const id: unknown = payload?.user_id;
      if (typeof id !== "string" || id === userId || !membersRef.current.includes(id)) return;
      setTypers((previous) => {
        const remaining = activeTypers(previous, Date.now(), userId).filter((entry) => entry.id !== id);
        return payload.active === true ? [...remaining, { id, expiresAt: Date.now() + TYPING_EXPIRES_MS }] : remaining;
      });
    });
    // Private channels use the current authenticated token; join once per room.
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (!mounted) return;
      channel.subscribe((status) => {
        channelRef.current = status === "SUBSCRIBED" ? channel : null;
      });
    }).catch(() => { /* Optional activity must not interrupt the conversation. */ });
    const expiry = setInterval(() => {
      setTypers((previous) => {
        const next = activeTypers(previous, Date.now(), userId);
        return next.length === previous.length ? previous : next;
      });
    }, 1000);
    const hide = () => { if (document.hidden) updateTyping(false); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      mounted = false;
      updateTyping(false);
      if (stopTimer.current) clearTimeout(stopTimer.current);
      clearInterval(expiry);
      document.removeEventListener("visibilitychange", hide);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [topic, userId, updateTyping]);

  return { typerIds: typers.map((entry) => entry.id), updateTyping };
}