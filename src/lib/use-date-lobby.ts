import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { subscribeSafely } from "@/lib/realtime";
import { toast } from "@/lib/toast";
import {
  DATE_LOBBY_TOPIC,
  normalizeDatePresence,
  pickDatePair,
  toDatePartner,
  type DateIntent,
  type DateMatch,
  type DateMode,
  type DatePartner,
  type DatePresence,
} from "@/lib/date-roulette";

const READY_TIMEOUT_MS = 28_000;
const LOBBY_CHECK_INTERVAL_MS = 1_800;

export type DateLobbyStatus = "idle" | "searching" | "ready";
export type DateLobbyRole = "host" | "guest";

type BroadcastPayload = Record<string, unknown>;

function makeOfferId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readPresences(channel: RealtimeChannel): DatePresence[] {
  let state: Record<string, unknown> = {};
  try {
    state = channel.presenceState() as Record<string, unknown>;
  } catch {
    return [];
  }
  const seen = new Set<string>();
  const result: DatePresence[] = [];
  for (const key of Object.keys(state)) {
    const value = state[key];
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      const presence = normalizeDatePresence(item);
      if (presence && !seen.has(presence.id)) {
        seen.add(presence.id);
        result.push(presence);
      }
    }
  }
  return result;
}

function sendBroadcast(channel: RealtimeChannel, event: string, payload: BroadcastPayload) {
  void Promise.resolve(
    channel.send({ type: "broadcast", event, payload }),
  ).catch((error) => console.debug("Date lobby broadcast failed", error));
}

export type UseDateLobbyOptions = {
  self: DatePartner | null;
  mode: DateMode;
  intent: DateIntent;
  blockedIds: ReadonlySet<string>;
  /** True only while the person is on the lobby screen and not in a voice call. */
  enabled: boolean;
  onMatched: (match: DateMatch) => void;
};

/**
 * The matchmaking lobby.
 *
 * While searching, the person is present in one shared Realtime channel. Every
 * client computes the same next pair from that presence snapshot: the earlier
 * waiter sends a targeted offer, the other person accepts by tapping Ready.
 * Both Ready taps open an ephemeral room (`offerId`) and the lobby is left.
 */
export function useDateLobby({
  self,
  mode,
  intent,
  blockedIds,
  enabled,
  onMatched,
}: UseDateLobbyOptions) {
  const [status, setStatus] = useState<DateLobbyStatus>("idle");
  const [partner, setPartner] = useState<DatePartner | null>(null);
  const [role, setRole] = useState<DateLobbyRole>("host");
  const [readyMine, setReadyMine] = useState(false);
  const [readyTheirs, setReadyTheirs] = useState(false);
  const [theirsSeen, setTheirsSeen] = useState(false);
  const [online, setOnline] = useState(0);
  const [connected, setConnected] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const statusRef = useRef<DateLobbyStatus>("idle");
  const partnerRef = useRef<DatePartner | null>(null);
  const roleRef = useRef<DateLobbyRole>("host");
  const offerIdRef = useRef<string | null>(null);
  const readyMineRef = useRef(false);
  const readyTheirsRef = useRef(false);
  const sinceRef = useRef(0);
  const recentRef = useRef<string[]>([]);
  const timerRef = useRef<number | null>(null);
  const pairTimerRef = useRef<number | null>(null);
  const sendingOfferRef = useRef(false);
  const matchedRef = useRef(false);

  const selfRef = useRef(self);
  const modeRef = useRef(mode);
  const intentRef = useRef(intent);
  const blockedRef = useRef(blockedIds);
  const enabledRef = useRef(enabled);
  const onMatchedRef = useRef(onMatched);
  selfRef.current = self;
  modeRef.current = mode;
  intentRef.current = intent;
  blockedRef.current = blockedIds;
  enabledRef.current = enabled;
  onMatchedRef.current = onMatched;

  const clearReadyTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const clearPairTimer = () => {
    if (pairTimerRef.current !== null) {
      window.clearTimeout(pairTimerRef.current);
      pairTimerRef.current = null;
    }
  };

  const addRecent = (id: string | null | undefined) => {
    if (!id) return;
    recentRef.current = [id, ...recentRef.current.filter((item) => item !== id)].slice(0, 8);
  };

  const presencePayload = (): DatePresence | null => {
    const me = selfRef.current;
    if (!me) return null;
    if (!sinceRef.current) sinceRef.current = Date.now();
    return {
      ...me,
      mode: modeRef.current,
      intent: intentRef.current,
      since: sinceRef.current,
      recent: recentRef.current.slice(0, 8),
      v: 1,
    };
  };

  const trackSelf = async () => {
    const channel = channelRef.current;
    const payload = presencePayload();
    if (!channel || !payload) return;
    try {
      await channel.track(payload);
    } catch (error) {
      // The SUBSCRIBED callback calls track again once the socket is joined.
      console.debug("Date lobby presence could not be sent yet", error);
    }
  };

  const readOthers = (): DatePresence[] => {
    const me = selfRef.current;
    if (!me) return [];
    const channel = channelRef.current;
    return channel ? readPresences(channel).filter((row) => row.id !== me.id) : [];
  };

  const refreshOnline = () => {
    const me = selfRef.current;
    if (!me) return;
    const count = readOthers().filter(
      (row) => row.mode === modeRef.current && !blockedRef.current.has(row.id),
    ).length;
    setOnline((previous) => (previous === count ? previous : count));
  };

  const resetReadyState = () => {
    partnerRef.current = null;
    offerIdRef.current = null;
    readyMineRef.current = false;
    readyTheirsRef.current = false;
    setPartner(null);
    setReadyMine(false);
    setReadyTheirs(false);
    setTheirsSeen(false);
  };

  const startReadyTimer = (offerId: string) => {
    stopAllTimers();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (statusRef.current !== "ready" || offerIdRef.current !== offerId) return;
      const channel = channelRef.current;
      const me = selfRef.current;
      const currentPartner = partnerRef.current;
      if (channel && me && currentPartner) {
        sendBroadcast(
          channel,
          roleRef.current === "host" ? "date-cancel" : "date-decline",
          {
            offerId,
            from: me.id,
            to: currentPartner.id,
            reason: "timeout",
          },
        );
      }
      const partnerId = currentPartner?.id ?? null;
      addRecent(partnerId);
      stopAllTimers();
      resetReadyState();
      if (statusRef.current === "ready") {
        statusRef.current = "searching";
        setStatus("searching");
        sinceRef.current = Date.now();
        void trackSelf();
        toast.info("No answer in time. Looking for someone new…");
      }
    }, READY_TIMEOUT_MS);
  };

  const enterReady = (
    nextPartner: DatePartner,
    nextRole: DateLobbyRole,
    offerId: string,
  ) => {
    partnerRef.current = nextPartner;
    offerIdRef.current = offerId;
    roleRef.current = nextRole;
    readyMineRef.current = false;
    readyTheirsRef.current = false;
    statusRef.current = "ready";
    setPartner(nextPartner);
    setRole(nextRole);
    setReadyMine(false);
    setReadyTheirs(false);
    setTheirsSeen(false);
    setStatus("ready");
    startReadyTimer(offerId);
  };

  const goSearching = (addRecentId?: string | null) => {
    if (!enabledRef.current || matchedRef.current) return;
    stopAllTimers();
    addRecent(addRecentId);
    resetReadyState();
    statusRef.current = "searching";
    setStatus("searching");
    sinceRef.current = Date.now();
    sendingOfferRef.current = false;
    setOnline(0);
    void trackSelf();
  };

  const finalizeMatch = () => {
    if (matchedRef.current) return;
    const me = selfRef.current;
    const currentPartner = partnerRef.current;
    const offerId = offerIdRef.current;
    if (!me || !currentPartner || !offerId) return;

    matchedRef.current = true;
    stopAllTimers();
    clearPairTimer();
    const wasHost = roleRef.current === "host";
    addRecent(currentPartner.id);
    statusRef.current = "idle";
    setStatus("idle");
    const channel = channelRef.current;
    if (channel) void channel.untrack().catch(() => {});
    resetReadyState();
    offerIdRef.current = null;
    onMatchedRef.current({
      offerId,
      partner: currentPartner,
      me,
      mode: modeRef.current,
      intent: intentRef.current,
      isHost: wasHost,
    });
  };

  const checkForPair = () => {
    if (!enabledRef.current || matchedRef.current || statusRef.current !== "searching") return;
    const me = selfRef.current;
    const channel = channelRef.current;
    if (!me || !channel || sendingOfferRef.current) return;

    const mine = presencePayload();
    if (!mine) return;
    const others = readOthers();
    const waitingCount = others.filter(
      (row) => row.mode === modeRef.current && !blockedRef.current.has(row.id),
    ).length;
    setOnline((previous) => (previous === waitingCount ? previous : waitingCount));

    const pair = pickDatePair([...others, mine], {
      blocked: blockedRef.current,
      now: Date.now(),
    });
    if (!pair) return;
    const [first, second] = pair;
    // Only the earlier waiter sends the invite. The other side waits for it,
    // so two people never invite two different partners at the same time.
    if (first.id !== me.id) return;

    sendingOfferRef.current = true;
    try {
      const offerId = makeOfferId();
      enterReady(toDatePartner(second), "host", offerId);
      void channel.untrack().catch(() => {});
      sendBroadcast(channel, "date-offer", {
        offerId,
        from: me.id,
        to: second.id,
        mode: modeRef.current,
        presence: mine,
      });
    } finally {
      sendingOfferRef.current = false;
    }
  };

  const stopAllTimers = () => {
    clearReadyTimer();
    clearPairTimer();
  };

  const schedulePairCheck = (delay = 180) => {
    clearPairTimer();
    pairTimerRef.current = window.setTimeout(() => {
      pairTimerRef.current = null;
      checkForPair();
    }, delay);
  };

  const helpersRef = useRef({
    checkForPair,
    finalizeMatch,
    goSearching,
    refreshOnline,
    schedulePairCheck,
    stopAllTimers,
    trackSelf,
  });
  helpersRef.current = {
    checkForPair,
    finalizeMatch,
    goSearching,
    refreshOnline,
    schedulePairCheck,
    stopAllTimers,
    trackSelf,
  };

  const selfId = self?.id ?? "";

  // One lobby connection for the whole time the person is on the Date screen.
  // It unsubscribes when a date starts (enabled=false) or the route closes.
  useEffect(() => {
    if (!enabled || !selfId) return;
    const me = selfRef.current;
    if (!me) return;

    matchedRef.current = false;
    sendingOfferRef.current = false;
    statusRef.current = "idle";
    setStatus("idle");
    resetReadyState();
    setOnline(0);
    setConnected(false);

    const channel = supabase.channel(DATE_LOBBY_TOPIC, {
      config: {
        presence: { key: me.id },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        helpersRef.current.refreshOnline();
        if (statusRef.current === "searching") helpersRef.current.schedulePairCheck();
      })
      .on("broadcast", { event: "date-offer" }, ({ payload }) => {
        const data = (payload ?? {}) as BroadcastPayload;
        const to = typeof data.to === "string" ? data.to : "";
        const from = typeof data.from === "string" ? data.from : "";
        const offerId = typeof data.offerId === "string" ? data.offerId : "";
        if (!to || !from || !offerId || to !== me.id || from === me.id) return;
        const currentChannel = channelRef.current;
        if (!currentChannel) return;

        if (statusRef.current !== "searching") {
          sendBroadcast(currentChannel, "date-decline", {
            offerId,
            from: me.id,
            to: from,
            reason: "busy",
          });
          return;
        }
        if (blockedRef.current.has(from) || recentRef.current.includes(from)) {
          sendBroadcast(currentChannel, "date-decline", {
            offerId,
            from: me.id,
            to: from,
            reason: "skip",
          });
          return;
        }

        const fromPresence =
          readPresences(currentChannel).find((row) => row.id === from) ??
          normalizeDatePresence(data.presence);
        if (!fromPresence || fromPresence.id !== from || fromPresence.mode !== modeRef.current) {
          sendBroadcast(currentChannel, "date-decline", {
            offerId,
            from: me.id,
            to: from,
            reason: "busy",
          });
          return;
        }

        enterReady(toDatePartner(fromPresence), "guest", offerId);
        void currentChannel.untrack().catch(() => {});
        sendBroadcast(currentChannel, "date-offer-ack", {
          offerId,
          from: me.id,
          to: from,
        });
      })
      .on("broadcast", { event: "date-offer-ack" }, ({ payload }) => {
        const data = (payload ?? {}) as BroadcastPayload;
        if (
          typeof data.offerId !== "string" ||
          data.offerId !== offerIdRef.current ||
          data.to !== me.id ||
          data.from !== partnerRef.current?.id ||
          statusRef.current !== "ready"
        ) {
          return;
        }
        setTheirsSeen(true);
      })
      .on("broadcast", { event: "date-ready" }, ({ payload }) => {
        const data = (payload ?? {}) as BroadcastPayload;
        if (
          typeof data.offerId !== "string" ||
          data.offerId !== offerIdRef.current ||
          data.to !== me.id ||
          data.from !== partnerRef.current?.id ||
          statusRef.current !== "ready"
        ) {
          return;
        }
        readyTheirsRef.current = true;
        setReadyTheirs(true);
        if (readyMineRef.current) helpersRef.current.finalizeMatch();
      })
      .on("broadcast", { event: "date-decline" }, ({ payload }) => {
        const data = (payload ?? {}) as BroadcastPayload;
        if (
          typeof data.offerId !== "string" ||
          data.offerId !== offerIdRef.current ||
          data.to !== me.id ||
          data.from !== partnerRef.current?.id ||
          statusRef.current !== "ready"
        ) {
          return;
        }
        const reason = typeof data.reason === "string" ? data.reason : "declined";
        const partnerId = partnerRef.current?.id ?? null;
        stopAllTimers();
        resetReadyState();
        if (reason === "busy") {
          helpersRef.current.goSearching();
        } else {
          helpersRef.current.goSearching(partnerId);
          if (reason !== "timeout") toast.info("They passed this time. Finding someone new…");
        }
      })
      .on("broadcast", { event: "date-cancel" }, ({ payload }) => {
        const data = (payload ?? {}) as BroadcastPayload;
        if (
          typeof data.offerId !== "string" ||
          data.offerId !== offerIdRef.current ||
          data.to !== me.id ||
          data.from !== partnerRef.current?.id ||
          statusRef.current !== "ready"
        ) {
          return;
        }
        const partnerId = partnerRef.current?.id ?? null;
        stopAllTimers();
        resetReadyState();
        helpersRef.current.goSearching(partnerId);
        toast.info("They cancelled. Finding someone new…");
      });

    subscribeSafely(channel, (state) => {
      if (state === "SUBSCRIBED") {
        setConnected(true);
        if (statusRef.current === "searching") {
          void helpersRef.current.trackSelf();
          helpersRef.current.schedulePairCheck(60);
        }
      } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        setConnected(false);
      }
    });

    return () => {
      stopAllTimers();
      clearPairTimer();
      const cleanupChannel = channelRef.current;
      const stillReady = statusRef.current === "ready";
      const currentPartner = partnerRef.current;
      const offerId = offerIdRef.current;
      if (stillReady && cleanupChannel && currentPartner && offerId) {
        sendBroadcast(
          cleanupChannel,
          roleRef.current === "host" ? "date-cancel" : "date-decline",
          {
            offerId,
            from: me.id,
            to: currentPartner.id,
            reason: "left",
          },
        );
      }
      channelRef.current = null;
      statusRef.current = "idle";
      setStatus("idle");
      setConnected(false);
      setOnline(0);
      resetReadyState();
      if (cleanupChannel) void supabase.removeChannel(cleanupChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, selfId]);

  // A gentle poll keeps pairing alive if a presence sync is missed on a flaky
  // mobile connection. Presence sync still drives the normal fast path.
  useEffect(() => {
    if (!enabled || status !== "searching") return;
    const timer = window.setInterval(() => {
      helpersRef.current.checkForPair();
    }, LOBBY_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, status]);

  const start = useCallback(() => {
    if (!selfRef.current || !enabledRef.current || matchedRef.current) return;
    if (statusRef.current === "searching" || statusRef.current === "ready") return;
    statusRef.current = "searching";
    setStatus("searching");
    sinceRef.current = Date.now();
    sendingOfferRef.current = false;
    setOnline(0);
    void helpersRef.current.trackSelf();
    helpersRef.current.schedulePairCheck(60);
  }, []);

  const cancel = useCallback(() => {
    if (statusRef.current !== "searching") return;
    clearPairTimer();
    statusRef.current = "idle";
    setStatus("idle");
    setOnline(0);
    const channel = channelRef.current;
    if (channel) void channel.untrack().catch(() => {});
  }, []);

  const markReady = useCallback(() => {
    if (statusRef.current !== "ready" || readyMineRef.current) return;
    const me = selfRef.current;
    const currentPartner = partnerRef.current;
    const offerId = offerIdRef.current;
    const channel = channelRef.current;
    if (!me || !currentPartner || !offerId || !channel) return;
    readyMineRef.current = true;
    setReadyMine(true);
    sendBroadcast(channel, "date-ready", {
      offerId,
      from: me.id,
      to: currentPartner.id,
    });
    if (readyTheirsRef.current) helpersRef.current.finalizeMatch();
  }, []);

  const skip = useCallback(() => {
    if (statusRef.current !== "ready") return;
    const me = selfRef.current;
    const currentPartner = partnerRef.current;
    const offerId = offerIdRef.current;
    const channel = channelRef.current;
    const wasHost = roleRef.current === "host";
    if (me && currentPartner && offerId && channel) {
      sendBroadcast(channel, wasHost ? "date-cancel" : "date-decline", {
        offerId,
        from: me.id,
        to: currentPartner.id,
        reason: "declined",
      });
    }
    // Skip is deliberate: drop the handshake before re-entering the queue so
    // the other person gets one clear signal, not a cancel plus a decline.
    stopAllTimers();
    statusRef.current = "idle";
    setStatus("idle");
    helpersRef.current.goSearching(currentPartner?.id ?? null);
  }, []);

  return useMemo(
    () => ({
      status,
      partner,
      role,
      readyMine,
      readyTheirs,
      theirsSeen,
      online,
      connected,
      start,
      cancel,
      markReady,
      skip,
    }),
    [status, partner, role, readyMine, readyTheirs, theirsSeen, online, connected, start, cancel, markReady, skip],
  );
}
