import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import {
  ArrowLeft,
  AudioLines,
  Ban,
  Flag,
  Heart,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldAlert,
  Shuffle,
  SkipForward,
  Sparkles,
  SwitchCamera,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { RizzPixelCat, type PixelCatMood } from "@/components/date/RizzPixelCat";
import { DateReportCard } from "@/components/date/DateReportCard";
import "./date.css";
import { supabase } from "@/integrations/supabase/client";
import { subscribeSafely } from "@/lib/realtime";
import { blockUser } from "@/lib/social";
import { toast } from "@/lib/toast";
import { useDateMedia } from "@/lib/use-date-media";
import { useDateVoiceNotes } from "@/lib/use-date-voice-notes";
import { useCallWakeLock } from "@/lib/wake-lock";
import {
  buildLocalDateReport,
  fetchDateReport,
  fetchSmartDateLines,
  type DateAnalysisInput,
  type DateReport,
} from "@/lib/date-analysis";
import { cn } from "@/lib/utils";
import {
  buildRizzLines,
  dateIntentLabel,
  dateModeLabel,
  formatDateElapsed,
  saveLocalDateReport,
  sharedInterests,
  type DateMatch,
  type DatePartner,
  type RizzLine,
} from "@/lib/date-roulette";

type RoomPhase = "chatting" | "spark" | "result";
type RoomResult = "match" | "none" | "left" | "nexted";
type SparkVote = "spark" | "pass";

type ChatMessage = {
  id: string;
  from: "me" | "them" | "system";
  body: string;
  at: number;
};

export type DateRoomExit = "requeue" | "lobby";

type Broadcast = Record<string, unknown>;

function makeId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || "them";
}

function chatTime(at: number): string {
  try {
    return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

/**
 * One live date. Everything inside is ephemeral: the room channel closes when
 * the screen closes, chat is never written to a table, and video stops as soon
 * as the spark screen opens.
 */
export function DateRoom({
  match,
  onExit,
  onOpenDm,
  onBlocked,
}: {
  match: DateMatch;
  onExit: (mode: DateRoomExit) => void;
  onOpenDm: (partnerId: string) => void;
  onBlocked: (partnerId: string) => void;
}) {
  const { offerId, partner, me, mode, intent } = match;

  const [phase, setPhase] = useState<RoomPhase>("chatting");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [rizzOpen, setRizzOpen] = useState(true);
  const [lineVariant, setLineVariant] = useState(0);
  const [flash, setFlash] = useState<{ mood: PixelCatMood; text: string } | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [myVote, setMyVote] = useState<SparkVote | null>(null);
  const [result, setResult] = useState<RoomResult | null>(null);
  const [resultNote, setResultNote] = useState<string | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [channelReady, setChannelReady] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [voiceNotesOn, setVoiceNotesOn] = useState(false);
  const [callConnected, setCallConnected] = useState(false);
  const [aiLines, setAiLines] = useState<string[]>([]);
  const [aiTip, setAiTip] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [report, setReport] = useState<DateReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const phaseRef = useRef<RoomPhase>("chatting");
  const chatOpenRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const startedAtRef = useRef(Date.now());
  const lastActivityRef = useRef(Date.now());
  const myVoteRef = useRef<SparkVote | null>(null);
  const theirVoteRef = useRef<SparkVote | null>(null);
  const sparkTimerRef = useRef<number | null>(null);
  const partnerTypingTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef(0);
  const partnerSeenRef = useRef(false);
  const suppressLeaveRef = useRef(false);
  const blockingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const rizzUsedRef = useRef(0);
  const aiReqRef = useRef(0);
  const reportReqRef = useRef(0);
  const reportStartedRef = useRef(false);

  phaseRef.current = phase;
  chatOpenRef.current = chatOpen;
  messagesRef.current = messages;

  const media = useDateMedia({
    roomId: offerId,
    selfId: me.id,
    peerId: partner.id,
    enabled: phase === "chatting" && mode === "video",
  });
  useCallWakeLock(phase === "chatting" && mode === "video");
  const voiceNotes = useDateVoiceNotes({
    enabled: voiceNotesOn && mode === "video" && phase === "chatting",
    active: phase === "chatting" && mode === "video",
  });

  useEffect(() => {
    if (!voiceNotes.error) return;
    toast.info(voiceNotes.error);
    setVoiceNotesOn(false);
  }, [voiceNotes.error]);

  const shared = useMemo(() => sharedInterests(me, partner), [me, partner]);
  const rizzLines = useMemo(
    () => buildRizzLines(partner, me, intent, lineVariant),
    [partner, me, intent, lineVariant],
  );
  const userMessageCount = messages.filter((message) => message.from !== "system").length;

  const clearSparkTimer = () => {
    if (sparkTimerRef.current !== null) {
      window.clearTimeout(sparkTimerRef.current);
      sparkTimerRef.current = null;
    }
  };

  const clearTypingTimer = () => {
    if (partnerTypingTimerRef.current !== null) {
      window.clearTimeout(partnerTypingTimerRef.current);
      partnerTypingTimerRef.current = null;
    }
  };

  const broadcast = (event: string, payload: Broadcast) => {
    const channel = channelRef.current;
    if (!channel) return;
    void Promise.resolve(
      channel.send({ type: "broadcast", event, payload: { from: me.id, to: partner.id, ...payload } }),
    ).catch((error) => console.debug("Date room broadcast failed", error));
  };

  const sendThen = (event: string, payload: Broadcast, callback: () => void) => {
    const channel = channelRef.current;
    if (!channel) {
      callback();
      return;
    }
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      callback();
    };
    void Promise.resolve(channel.send({ type: "broadcast", event, payload }))
      .catch(() => {})
      .finally(run);
    window.setTimeout(run, 160);
  };

  const appendMessage = (message: ChatMessage) => {
    setMessages((previous) => {
      if (previous.some((item) => item.id === message.id)) return previous;
      const next = [...previous, message].slice(-200);
      messagesRef.current = next;
      return next;
    });
  };

  const flashCat = (mood: PixelCatMood, text: string) => {
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    setFlash({ mood, text });
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlash(null);
    }, 2600);
  };

  const enterSpark = () => {
    if (phaseRef.current !== "chatting") return;
    phaseRef.current = "spark";
    setPhase("spark");
    setPartnerTyping(false);
    setChatOpen(false);
    clearTypingTimer();
    lastActivityRef.current = Date.now();
  };

  const resolveSpark = () => {
    const mine = myVoteRef.current;
    const theirs = theirVoteRef.current;
    if (!mine || !theirs) return;
    clearSparkTimer();
    const matched = mine === "spark" && theirs === "spark";
    phaseRef.current = "result";
    setPhase("result");
    setResult(matched ? "match" : "none");
    setResultNote(null);
  };

  const partnerMovedOn = () => {
    if (phaseRef.current === "result") return;
    clearSparkTimer();
    clearTypingTimer();
    setPartnerTyping(false);
    phaseRef.current = "result";
    setPhase("result");
    setResult("nexted");
    setResultNote(`${partner.name} moved on to the next date.`);
  };

  const partnerLeft = (reason: "left" | "join" | "blocked") => {
    if (phaseRef.current === "result") return;
    clearSparkTimer();
    clearTypingTimer();
    setPartnerTyping(false);
    if (phaseRef.current === "spark") {
      // Leaving before the spark check finishes counts as "no match"; it never
      // reveals how either person voted.
      phaseRef.current = "result";
      setPhase("result");
      setResult("none");
      setResultNote(null);
      return;
    }
    phaseRef.current = "result";
    setPhase("result");
    setResult("left");
    setResultNote(
      reason === "join"
        ? `${partner.name} couldn't join this date.`
        : reason === "blocked"
          ? "This date has ended."
          : `${partner.name} left the date.`,
    );
  };

  const partnerEnded = () => {
    if (phaseRef.current === "chatting") enterSpark();
  };

  const partnerBlockedMe = () => {
    onBlocked(partner.id);
    clearSparkTimer();
    clearTypingTimer();
    setPartnerTyping(false);
    phaseRef.current = "result";
    setPhase("result");
    setResult("left");
    setResultNote("This date has ended.");
  };

  const partnerVoted = (raw: unknown) => {
    if (phaseRef.current !== "spark") return;
    const vote: SparkVote | null = raw === "spark" || raw === "pass" ? raw : null;
    if (!vote) return;
    theirVoteRef.current = vote;
    if (myVoteRef.current) resolveSpark();
  };

  const helpersRef = useRef({
    appendMessage,
    enterSpark,
    flashCat,
    partnerBlockedMe,
    partnerEnded,
    partnerLeft,
    partnerMovedOn,
    partnerVoted,
  });
  helpersRef.current = {
    appendMessage,
    enterSpark,
    flashCat,
    partnerBlockedMe,
    partnerEnded,
    partnerLeft,
    partnerMovedOn,
    partnerVoted,
  };

  // Room connection: chat, typing, spark votes and presence for one pair.
  useEffect(() => {
    partnerSeenRef.current = false;
    suppressLeaveRef.current = false;
    startedAtRef.current = Date.now();
    lastActivityRef.current = Date.now();

    const channel = supabase.channel(`rizz:date:room:${offerId}`, {
      config: {
        presence: { key: me.id },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;
    let joinTimer: number | null = null;

    channel
      .on("broadcast", { event: "date-chat" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id || typeof data.body !== "string") return;
        const body = data.body.trim().slice(0, 500);
        if (!body) return;
        const id = typeof data.id === "string" && data.id ? data.id : makeId();
        const at = typeof data.at === "number" ? data.at : Date.now();
        helpersRef.current.appendMessage({ id, from: "them", body, at });
        lastActivityRef.current = Date.now();
        setPartnerTyping(false);
        clearTypingTimer();
        if (mode === "video" && !chatOpenRef.current) {
          setUnread((count) => count + 1);
        }
        const replies = [
          "Ooh, they replied. Keep it going.",
          "That's a good sign. Ask one back.",
          "They're giving you something to work with.",
        ];
        helpersRef.current.flashCat("blush", replies[Math.floor(Math.random() * replies.length)]);
      })
      .on("broadcast", { event: "date-typing" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id) return;
        lastActivityRef.current = Date.now();
        setPartnerTyping(true);
        clearTypingTimer();
        partnerTypingTimerRef.current = window.setTimeout(() => {
          partnerTypingTimerRef.current = null;
          setPartnerTyping(false);
        }, 2400);
      })
      .on("broadcast", { event: "date-end" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id) return;
        helpersRef.current.partnerEnded();
      })
      .on("broadcast", { event: "date-next" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id) return;
        helpersRef.current.partnerMovedOn();
      })
      .on("broadcast", { event: "date-leave" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id) return;
        helpersRef.current.partnerLeft("left");
      })
      .on("broadcast", { event: "date-block" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id) return;
        helpersRef.current.partnerBlockedMe();
      })
      .on("broadcast", { event: "date-spark" }, ({ payload }) => {
        const data = (payload ?? {}) as Broadcast;
        if (data.from !== partner.id) return;
        helpersRef.current.partnerVoted(data.vote);
      })
      .on("presence", { event: "sync" }, () => {
        let keys: string[] = [];
        try {
          keys = Object.keys(channel.presenceState());
        } catch {
          keys = [];
        }
        if (keys.includes(partner.id)) {
          partnerSeenRef.current = true;
          if (joinTimer !== null) {
            window.clearTimeout(joinTimer);
            joinTimer = null;
          }
          return;
        }
        if (
          partnerSeenRef.current &&
          (phaseRef.current === "chatting" || phaseRef.current === "spark")
        ) {
          helpersRef.current.partnerLeft("left");
        }
      });

    subscribeSafely(channel, (state) => {
      if (state === "SUBSCRIBED") {
        setChannelReady(true);
        void channel.track({ id: me.id, name: me.name }).catch(() => {});
        if (joinTimer !== null) window.clearTimeout(joinTimer);
        joinTimer = window.setTimeout(() => {
          joinTimer = null;
          if (!partnerSeenRef.current && phaseRef.current === "chatting") {
            helpersRef.current.partnerLeft("join");
          }
        }, 12_000);
      } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        setChannelReady(false);
      }
    });

    if (messagesRef.current.length === 0) {
      helpersRef.current.appendMessage({
        id: `system-${offerId}`,
        from: "system",
        body: `You're both in. Say hi to ${partner.name}.`,
        at: Date.now(),
      });
    }

    return () => {
      if (joinTimer !== null) window.clearTimeout(joinTimer);
      clearTypingTimer();
      clearSparkTimer();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      const shouldTellPartner = phaseRef.current === "chatting" && !suppressLeaveRef.current;
      if (channelRef.current === channel) channelRef.current = null;
      if (shouldTellPartner) {
        void Promise.resolve(
          channel.send({
            type: "broadcast",
            event: "date-leave",
            payload: { from: me.id, to: partner.id },
          }),
        )
          .catch(() => {})
          .finally(() => {
            void supabase.removeChannel(channel);
          });
      } else {
        void supabase.removeChannel(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerId, me.id, partner.id]);

  // Chat grows from the bottom; keep the latest bubble in view.
  useEffect(() => {
    const end = messagesEndRef.current;
    if (end) end.scrollIntoView({ block: "end" });
  }, [messages, partnerTyping, chatOpen, phase]);

  useEffect(() => {
    if (phase !== "chatting") return;
    const tick = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "chatting") {
      setQuiet(false);
      return;
    }
    const timer = window.setInterval(() => {
      setQuiet(Date.now() - lastActivityRef.current > 24_000);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(
    () => () => {
      reportReqRef.current += 1;
      aiReqRef.current += 1;
    },
    [],
  );

  // Read the finished date once: chat transcript, call signals and any voice
  // notes captured on this device. The transcript is sent once for this report.
  useEffect(() => {
    if (phase !== "result" || reportStartedRef.current) return;
    reportStartedRef.current = true;
    const request = ++reportReqRef.current;
    setReportLoading(true);
    setReport(null);
    const chat = messagesRef.current
      .filter((message) => message.from !== "system")
      .map((message) => ({
        from: message.from as "me" | "them",
        body: message.body,
        at: message.at,
      }));
    const input: DateAnalysisInput = {
      mode,
      intent,
      partnerName: partner.name,
      partnerInterests: partner.interests ?? [],
      sharedInterests: shared,
      durationSec: elapsed,
      matched: result === "match",
      callConnected: mode === "video" && callConnected,
      rizzLinesUsed: rizzUsedRef.current,
      messages: chat,
      voiceNotes: voiceNotes.notes,
    };
    void fetchDateReport(input)
      .then((next) => {
        if (request !== reportReqRef.current) return;
        setReport(next);
        setReportLoading(false);
      })
      .catch((error) => {
        console.debug("Date report failed", error);
        if (request !== reportReqRef.current) return;
        setReport(buildLocalDateReport(input));
        setReportLoading(false);
      });
  }, [phase, result, mode, intent, partner, shared, elapsed, callConnected, voiceNotes.notes]);

  // Attach media streams to the two video elements. The remote <video> stays
  // mounted in video mode so its audio keeps playing even when the camera is off.
  useEffect(() => {
    if (mode !== "video" || phase !== "chatting") return;
    const element = remoteVideoRef.current;
    if (!element || !media.remoteStream) return;
    element.srcObject = media.remoteStream;
    setCallConnected(true);
    setSoundBlocked(false);
    void element.play().catch(() => setSoundBlocked(true));
  }, [mode, phase, media.remoteStream]);

  useEffect(() => {
    if (mode !== "video" || phase !== "chatting") return;
    const element = localVideoRef.current;
    if (!element || !media.localStream) return;
    element.srcObject = media.localStream;
    void element.play().catch(() => {});
  }, [mode, phase, media.localStream]);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (phaseRef.current !== "chatting") return;
    if (value.trim() && Date.now() - lastTypingSentRef.current > 1100) {
      lastTypingSentRef.current = Date.now();
      broadcast("date-typing", {});
    }
  };

  const sendMessage = () => {
    if (phaseRef.current !== "chatting") return;
    const body = draft.trim().slice(0, 500);
    if (!body) return;
    const at = Date.now();
    const message: ChatMessage = { id: makeId(), from: "me", body, at };
    appendMessage(message);
    setDraft("");
    lastActivityRef.current = at;
    setQuiet(false);
    setRizzOpen(false);
    flashCat("hype", "Delivered. Keep the vibe going.");
    broadcast("date-chat", { id: message.id, name: me.name, body, at });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    sendMessage();
  };

  const applyDraft = (text: string) => {
    setDraft(text.slice(0, 500));
    setRizzOpen(false);
    if (mode === "video") openChat(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const useLine = (line: RizzLine) => {
    rizzUsedRef.current += 1;
    applyDraft(line.text);
  };

  const useAiLine = (text: string) => {
    rizzUsedRef.current += 1;
    applyDraft(text);
  };

  const askAiLines = () => {
    if (aiLoading || phaseRef.current !== "chatting") return;
    const request = ++aiReqRef.current;
    const recent = messagesRef.current
      .filter((message) => message.from !== "system")
      .slice(-8)
      .map((message) => ({
        from: message.from as "me" | "them",
        body: message.body.slice(0, 300),
      }));
    const fallbackLines = buildRizzLines(partner, me, intent, lineVariant + 1).map(
      (line) => line.text,
    );
    setAiLoading(true);
    setRizzOpen(true);
    flashCat("thinking", "Gimme a second. I'm reading this chat.");
    void fetchSmartDateLines(
      {
        mode,
        intent,
        partnerName: partner.name,
        partnerInterests: partner.interests ?? [],
        sharedInterests: shared,
        recentMessages: recent,
      },
      fallbackLines,
    )
      .then((nextLines) => {
        if (request !== aiReqRef.current) return;
        setAiLines(nextLines.lines);
        setAiTip(nextLines.tip);
        setAiLoading(false);
        flashCat(
          nextLines.source === "ai" ? "hype" : "idle",
          nextLines.source === "ai"
            ? "Fresh lines, made for this chat."
            : "Rizz AI is resting. Here are backup lines.",
        );
      })
      .catch(() => {
        if (request !== aiReqRef.current) return;
        setAiLoading(false);
        toast.error("Rizz AI couldn't connect right now.");
      });
  };

  const toggleVoiceNotes = () => {
    if (phaseRef.current !== "chatting") return;
    if (!voiceNotes.supported) {
      toast.info(
        "Voice notes are not supported in this browser. Rizz AI still reads your chat and call signals.",
      );
      return;
    }
    const next = !voiceNotesOn;
    setVoiceNotesOn(next);
    flashCat(
      next ? "listening" : "idle",
      next
        ? "Voice notes on. I'll add what you say to the date report."
        : "Voice notes off.",
    );
  };

  const refreshLines = () => setLineVariant((variant) => variant + 1);

  const openChat = (open: boolean) => {
    setChatOpen(open);
    chatOpenRef.current = open;
    if (open) setUnread(0);
  };

  const handleNext = () => {
    if (phaseRef.current !== "chatting") return;
    suppressLeaveRef.current = true;
    sendThen("date-next", {}, () => onExit("requeue"));
  };

  const handleEndDate = () => {
    if (phaseRef.current !== "chatting") return;
    broadcast("date-end", {});
    enterSpark();
  };

  const voteSpark = (vote: SparkVote) => {
    if (phaseRef.current !== "spark" || myVoteRef.current) return;
    myVoteRef.current = vote;
    setMyVote(vote);
    broadcast("date-spark", { vote });
    if (theirVoteRef.current) {
      resolveSpark();
      return;
    }
    if (sparkTimerRef.current === null) {
      sparkTimerRef.current = window.setTimeout(() => {
        sparkTimerRef.current = null;
        if (phaseRef.current !== "spark") return;
        phaseRef.current = "result";
        setPhase("result");
        setResult("none");
        setResultNote(null);
      }, 30_000);
    }
  };

  const handleBlock = async (kind: "report" | "block") => {
    if (blockingRef.current) return;
    blockingRef.current = true;
    setBlocking(true);
    try {
      await blockUser(me.id, partner.id);
      if (kind === "report") {
        saveLocalDateReport({
          partnerId: partner.id,
          partnerName: partner.name,
          offerId,
          mode,
          reason: "date_report",
        });
      }
      suppressLeaveRef.current = true;
      onBlocked(partner.id);
      toast.success(
        kind === "report"
          ? "Report saved and blocked. Finding someone new…"
          : `${partner.name} is blocked. Finding someone new…`,
      );
      const channel = channelRef.current;
      if (channel) {
        let done = false;
        const leave = () => {
          if (done) return;
          done = true;
          onExit("requeue");
        };
        void Promise.resolve(
          channel.send({
            type: "broadcast",
            event: "date-block",
            payload: { from: me.id, to: partner.id },
          }),
        )
          .catch(() => {})
          .finally(leave);
        window.setTimeout(leave, 160);
      } else {
        onExit("requeue");
      }
    } catch (error) {
      console.debug("Could not block date partner", error);
      toast.error("Couldn't block right now. Try again.");
      blockingRef.current = false;
      setBlocking(false);
    }
  };

  const playRemoteAudio = () => {
    const element = remoteVideoRef.current;
    if (!element) return;
    void element
      .play()
      .then(() => setSoundBlocked(false))
      .catch(() => setSoundBlocked(true));
  };

  const catMood: PixelCatMood =
    phase === "chatting"
      ? quiet
        ? "awkward"
        : flash?.mood ?? (partnerTyping ? "listening" : userMessageCount === 0 ? "curious" : "idle")
      : phase === "spark"
        ? "thinking"
        : result === "match"
          ? "celebrate"
          : result === "none"
            ? "sleepy"
            : "awkward";

  const catBubble =
    phase === "chatting"
      ? quiet
        ? "Quiet? Tap me and I'll hand you a rescue line."
        : flash?.text ??
          (partnerTyping
            ? "Ooh, they're typing…"
            : userMessageCount === 0
              ? `Say hi to ${firstNameOf(partner.name)}. A question beats a perfect line.`
              : "You're doing great. Keep it easy.")
      : phase === "spark"
        ? "So… did you feel a spark? Your answer stays private unless you both tap Spark."
        : result === "match"
          ? "You two are a match. Go say something good."
          : result === "none"
            ? "No spark? Happens. The next one is one tap away."
            : resultNote ?? "This date ended. Your next date is one tap away.";

  const showRemoteVideo = Boolean(media.remoteStream) && media.remoteCameraOn;
  const typingLabel = partnerTyping ? "typing…" : null;

  const chatPanel = (
    <DateChatPanel
      variant={mode === "video" ? "drawer" : "text"}
      partner={partner}
      me={me}
      shared={shared}
      intent={intent}
      messages={messages}
      userMessageCount={userMessageCount}
      draft={draft}
      onDraftChange={handleDraftChange}
      onSend={sendMessage}
      onSubmit={handleSubmit}
      inputRef={inputRef}
      partnerTyping={partnerTyping}
      rizzOpen={rizzOpen}
      aiLines={aiLines}
      aiTip={aiTip}
      aiLoading={aiLoading}
      onAskAiLines={askAiLines}
      onUseAiText={useAiLine}
      onToggleRizz={() => setRizzOpen((open) => !open)}
      rizzLines={rizzLines}
      onRefreshLines={refreshLines}
      onUseLine={useLine}
      catMood={catMood}
      catBubble={catBubble}
      quiet={quiet}
      onClose={mode === "video" ? () => openChat(false) : undefined}
      messagesEndRef={messagesEndRef}
    />
  );

  if (phase === "spark") {
    return (
      <div className="date-room date-room--result">
        <RoomTopBar
          partner={partner}
          mode={mode}
          status={dateModeLabel(mode)}
          onSafety={() => setSafetyOpen(true)}
        />
        <main className="date-result">
          <div className="date-result__glow" aria-hidden="true" />
          <div className="date-result__card">
            <div className="date-result__peer">
              <UserAvatar
                src={partner.avatarUrl ?? undefined}
                fallback={partner.name}
                size={64}
              />
              <div>
                <p className="date-kicker">Date complete</p>
                <h1 className="date-result__title">How did that feel?</h1>
              </div>
            </div>

            <div className="date-result__cat">
              <RizzPixelCat mood="thinking" size={168} label="Lil Rizz is thinking" />
              <p className="date-cat-bubble date-cat-bubble--center">{catBubble}</p>
            </div>

            {myVote ? (
              <div className="date-spark-wait" role="status" aria-live="polite">
                <span className={`date-spark-pill date-spark-pill--${myVote}`}>
                  {myVote === "spark" ? (
                    <>
                      <Heart className="h-4 w-4" aria-hidden="true" /> Spark sent
                    </>
                  ) : (
                    <>
                      <X className="h-4 w-4" aria-hidden="true" /> Pass sent
                    </>
                  )}
                </span>
                <p>
                  Waiting for {firstNameOf(partner.name)}
                  <span className="date-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </p>
              </div>
            ) : (
              <>
                <p className="date-result__copy">
                  Both people need to tap Spark to match. A Pass stays private.
                </p>
                <div className="date-spark-actions">
                  <button
                    type="button"
                    className="date-btn date-btn--spark"
                    onClick={() => voteSpark("spark")}
                  >
                    <Heart className="h-5 w-5" aria-hidden="true" />
                    Spark
                  </button>
                  <button
                    type="button"
                    className="date-btn date-btn--ghost"
                    onClick={() => voteSpark("pass")}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                    Pass
                  </button>
                </div>
              </>
            )}
          </div>
        </main>
        <SafetySheet
          open={safetyOpen}
          onOpenChange={setSafetyOpen}
          partner={partner}
          blocking={blocking}
          onBlock={handleBlock}
        />
      </div>
    );
  }

  if (phase === "result") {
    const isMatch = result === "match";
    return (
      <div className="date-room date-room--result" data-result={result ?? "left"}>
        <RoomTopBar
          partner={partner}
          mode={mode}
          status={isMatch ? "It's a match" : "Date ended"}
          onSafety={() => setSafetyOpen(true)}
        />
        <main className="date-result">
          <div className="date-result__glow" aria-hidden="true" />
          {isMatch && (
            <div className="date-confetti" aria-hidden="true">
              {Array.from({ length: 18 }).map((_, index) => (
                <span
                  key={index}
                  data-tone={index % 3}
                  style={{
                    left: `${(index * 37 + 6) % 100}%`,
                    animationDelay: `${(index % 6) * 0.28}s`,
                    animationDuration: `${2.2 + (index % 4) * 0.35}s`,
                  }}
                />
              ))}
            </div>
          )}
          <div className="date-result__card date-result__card--report">
            {isMatch && (
              <div className="date-result__pair" aria-hidden="true">
                <span className="date-result__avatar-ring">
                  <UserAvatar src={me.avatarUrl ?? undefined} fallback={me.name} size={64} />
                </span>
                <span className="date-result__heart">
                  <Heart className="h-6 w-6" />
                </span>
                <span className="date-result__avatar-ring">
                  <UserAvatar
                    src={partner.avatarUrl ?? undefined}
                    fallback={partner.name}
                    size={64}
                  />
                </span>
              </div>
            )}

            <div className="date-result__cat">
              <RizzPixelCat mood={catMood} size={170} label="Lil Rizz" />
              <p className="date-cat-bubble date-cat-bubble--center">{catBubble}</p>
            </div>

            <p className="date-kicker">
              {isMatch ? "Mutual spark" : result === "none" ? "Spark check" : "Date ended"}
            </p>
            <h1 className="date-result__title">
              {isMatch
                ? "It's a match!"
                : result === "none"
                  ? "No spark this time"
                  : result === "nexted"
                    ? "They moved on"
                    : "This date ended"}
            </h1>
            <p className="date-result__copy">
              {isMatch
                ? `You and ${firstNameOf(partner.name)} both tapped Spark. The chat is open in Messages.`
                : result === "none"
                  ? "That's okay. Not every date clicks, and the next one is one tap away."
                  : resultNote ?? "No pressure. You can hop back in whenever you're ready."}
            </p>

            <div className="date-result__actions">
              {isMatch ? (
                <button
                  type="button"
                  className="date-btn date-btn--primary"
                  onClick={() => onOpenDm(partner.id)}
                >
                  <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  Message {firstNameOf(partner.name)}
                </button>
              ) : (
                <button
                  type="button"
                  className="date-btn date-btn--primary"
                  onClick={() => onExit("requeue")}
                >
                  <Shuffle className="h-5 w-5" aria-hidden="true" />
                  Find another date
                </button>
              )}
              <button
                type="button"
                className="date-btn date-btn--ghost"
                onClick={() => onExit("lobby")}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to lobby
              </button>
            </div>
            <DateReportCard
              report={report}
              loading={reportLoading}
              mode={mode}
              matched={isMatch}
            />
          </div>
        </main>
        <SafetySheet
          open={safetyOpen}
          onOpenChange={setSafetyOpen}
          partner={partner}
          blocking={blocking}
          onBlock={handleBlock}
        />
      </div>
    );
  }

  if (mode === "text") {
    return (
      <div className="date-room date-room--text">
        <RoomTopBar
          partner={partner}
          mode={mode}
          status={typingLabel ?? formatDateElapsed(elapsed)}
          statusTone={partnerTyping ? "typing" : "timer"}
          onSafety={() => setSafetyOpen(true)}
        />
        <main className="date-text-shell">
          <section className="date-chat-card" aria-label={`Text date with ${partner.name}`}>
            {chatPanel}
            <div className="date-text-actions">
              <button
                type="button"
                className="date-btn date-btn--ghost date-btn--small"
                onClick={handleNext}
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Next date
              </button>
              <button
                type="button"
                className="date-btn date-btn--end date-btn--small"
                onClick={handleEndDate}
              >
                <PhoneOff className="h-4 w-4" aria-hidden="true" />
                End date
              </button>
            </div>
          </section>
        </main>
        <SafetySheet
          open={safetyOpen}
          onOpenChange={setSafetyOpen}
          partner={partner}
          blocking={blocking}
          onBlock={handleBlock}
        />
      </div>
    );
  }

  return (
    <div className="date-room date-room--video">
      <RoomTopBar
        partner={partner}
        mode={mode}
        status={typingLabel ?? formatDateElapsed(elapsed)}
        statusTone={partnerTyping ? "typing" : "timer"}
        onSafety={() => setSafetyOpen(true)}
      />

      <main className="date-stage">
        <div className="date-stage__media">
          <video
            ref={remoteVideoRef}
            className="date-remote-video"
            data-hidden={!showRemoteVideo}
            autoPlay
            playsInline
          />

          {!showRemoteVideo && (
            <div className="date-stage__placeholder">
              <div className="date-stage__halo" aria-hidden="true" />
              <UserAvatar
                src={partner.avatarUrl ?? undefined}
                fallback={partner.name}
                size={104}
              />
              <h1 className="date-stage__name">{partner.name}</h1>
              {partner.username && <p className="date-stage__handle">@{partner.username}</p>}
              <p className="date-stage__hint">
                {media.error
                  ? media.error
                  : media.status === "requesting"
                    ? "Getting your camera ready…"
                    : media.status === "connecting"
                      ? "Connecting your video…"
                      : media.remoteStream && !media.remoteCameraOn
                        ? `${firstNameOf(partner.name)} turned their camera off`
                        : channelReady
                          ? "Starting video…"
                          : "Joining the date room…"}
              </p>
            </div>
          )}

          {media.status === "failed" && media.error && showRemoteVideo && (
            <p className="date-media-note" role="status">
              {media.error}
            </p>
          )}

          {soundBlocked && (
            <button type="button" className="date-sound-prompt" onClick={playRemoteAudio}>
              Tap to hear {firstNameOf(partner.name)}
            </button>
          )}

          <div className="date-stage__chips">
            {shared.slice(0, 2).map((interest) => (
              <span key={interest} className="date-chip-tag">
                {interest}
              </span>
            ))}
            {voiceNotesOn && (
              <span className="date-voice-pill" role="status">
                <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
                {voiceNotes.listening ? "Voice notes on" : "Starting voice notes…"}
              </span>
            )}
          </div>

          <div className="date-local" data-hidden={!media.localStream}>
            <video
              ref={localVideoRef}
              data-hidden={!media.cameraOn}
              autoPlay
              playsInline
              muted
            />
            {!media.cameraOn && <span>Cam off</span>}
          </div>

          <button
            type="button"
            className="date-cat-overlay"
            onClick={() => {
              openChat(true);
              setRizzOpen(true);
            }}
            aria-label="Open Lil Rizz lines"
          >
            <span className="date-cat-overlay__bubble" aria-hidden="true">
              {catBubble}
            </span>
            <RizzPixelCat mood={catMood} size={84} />
          </button>

          <div className="date-controls">
            <div className="date-controls__group">
              <button
                type="button"
                className={cn("date-control", media.muted && "is-off")}
                onClick={media.toggleMute}
                disabled={!media.localStream}
                aria-label={media.muted ? "Unmute microphone" : "Mute microphone"}
                aria-pressed={media.muted}
              >
                {media.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                <span>{media.muted ? "Unmute" : "Mute"}</span>
              </button>
              <button
                type="button"
                className={cn("date-control", !media.cameraOn && "is-off")}
                onClick={media.toggleCamera}
                disabled={!media.localStream}
                aria-label={media.cameraOn ? "Turn camera off" : "Turn camera on"}
                aria-pressed={!media.cameraOn}
              >
                {media.cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                <span>{media.cameraOn ? "Camera" : "Cam off"}</span>
              </button>
              <button
                type="button"
                className="date-control"
                onClick={() => void media.flipCamera()}
                disabled={!media.localStream}
                aria-label="Flip camera"
              >
                <SwitchCamera className="h-5 w-5" />
                <span>Flip</span>
              </button>
              <button
                type="button"
                className={cn("date-control", voiceNotesOn && "is-on")}
                onClick={toggleVoiceNotes}
                aria-label={voiceNotesOn ? "Turn voice notes off" : "Turn voice notes on"}
                aria-pressed={voiceNotesOn}
                title="Adds what you say to the date report"
              >
                <AudioLines className="h-5 w-5" aria-hidden="true" />
                <span>{voiceNotesOn ? "On" : "Voice"}</span>
              </button>
              <button
                type="button"
                className="date-control date-control--chat"
                onClick={() => openChat(!chatOpen)}
                aria-label={unread > 0 ? `Open chat, ${unread} unread` : "Open chat"}
                aria-expanded={chatOpen}
              >
                <span className="relative">
                  <MessageCircle className="h-5 w-5" />
                  {unread > 0 && <span className="date-unread">{unread > 9 ? "9+" : unread}</span>}
                </span>
                <span>Chat</span>
              </button>
            </div>
            <div className="date-controls__group date-controls__group--end">
              <button
                type="button"
                className="date-pill date-pill--next"
                onClick={handleNext}
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Next
              </button>
              <button type="button" className="date-pill date-pill--end" onClick={handleEndDate}>
                <PhoneOff className="h-4 w-4" aria-hidden="true" />
                End date
              </button>
            </div>
          </div>
        </div>
      </main>

      {chatOpen && (
        <button
          type="button"
          className="date-chat-backdrop"
          aria-label="Close chat"
          onClick={() => openChat(false)}
        />
      )}
      <aside
        className={cn("date-chat-drawer", chatOpen && "is-open")}
        aria-hidden={!chatOpen}
        aria-label={`Chat with ${partner.name}`}
      >
        {chatPanel}
      </aside>

      <SafetySheet
        open={safetyOpen}
        onOpenChange={setSafetyOpen}
        partner={partner}
        blocking={blocking}
        onBlock={handleBlock}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Shared room chrome                                                         */
/* -------------------------------------------------------------------------- */

function RoomTopBar({
  partner,
  mode,
  status,
  statusTone = "timer",
  onSafety,
}: {
  partner: DatePartner;
  mode: "video" | "text";
  status: string;
  statusTone?: "timer" | "typing";
  onSafety: () => void;
}) {
  return (
    <header className="date-topbar">
      <span className="date-topbar__brand">
        {mode === "video" ? (
          <Video className="h-4 w-4" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
        )}
        <span>Rizz Date</span>
      </span>
      <div className="date-topbar__peer">
        <UserAvatar src={partner.avatarUrl ?? undefined} fallback={partner.name} size={34} />
        <div className="date-topbar__peer-text">
          <strong>{partner.name}</strong>
          <span className={statusTone === "typing" ? "is-typing" : undefined}>{status}</span>
        </div>
      </div>
      <button
        type="button"
        className="date-topbar__safety"
        onClick={onSafety}
        aria-label="Safety options"
        title="Safety options"
      >
        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
      </button>
    </header>
  );
}

function DateChatPanel({
  variant,
  partner,
  me,
  shared,
  intent,
  messages,
  userMessageCount,
  draft,
  onDraftChange,
  onSend,
  onSubmit,
  inputRef,
  partnerTyping,
  rizzOpen,
  aiLines,
  aiTip,
  aiLoading,
  onAskAiLines,
  onUseAiText,
  onToggleRizz,
  rizzLines,
  onRefreshLines,
  onUseLine,
  catMood,
  catBubble,
  quiet,
  onClose,
  messagesEndRef,
}: {
  variant: "text" | "drawer";
  partner: DatePartner;
  me: DatePartner;
  shared: string[];
  intent: DateMatch["intent"];
  messages: ChatMessage[];
  userMessageCount: number;
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  onSubmit: (event: FormEvent) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  partnerTyping: boolean;
  rizzOpen: boolean;
  aiLines: string[];
  aiTip: string | null;
  aiLoading: boolean;
  onAskAiLines: () => void;
  onUseAiText: (text: string) => void;
  onToggleRizz: () => void;
  rizzLines: RizzLine[];
  onRefreshLines: () => void;
  onUseLine: (line: RizzLine) => void;
  catMood: PixelCatMood;
  catBubble: string;
  quiet: boolean;
  onClose?: () => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
}) {
  const first = firstNameOf(partner.name);

  return (
    <div className={cn("date-chat", variant === "drawer" && "date-chat--drawer")}>
      {variant === "text" && (
        <div className="date-chat__intro">
          <UserAvatar src={partner.avatarUrl ?? undefined} fallback={partner.name} size={48} />
          <div className="min-w-0 flex-1">
            <div className="date-chat__name-row">
              <h2>{partner.name}</h2>
              {partner.username && <span>@{partner.username}</span>}
            </div>
            <div className="date-chat__meta">
              <span className="date-chip-tag date-chip-tag--soft">{dateIntentLabel(intent)}</span>
              {shared.slice(0, 3).map((interest) => (
                <span key={interest} className="date-chip-tag">
                  {interest}
                </span>
              ))}
              {!shared.length && partner.interests.slice(0, 2).map((interest) => (
                <span key={interest} className="date-chip-tag date-chip-tag--soft">
                  {interest}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {variant === "drawer" && (
        <div className="date-chat__drawer-head">
          <div className="min-w-0">
            <p className="date-kicker">Chat</p>
            <h2 className="truncate">{partner.name}</h2>
          </div>
          <button type="button" className="date-icon-button" onClick={onClose} aria-label="Close chat">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="date-messages" role="log" aria-live="polite" aria-label="Messages">
        {userMessageCount === 0 && variant === "text" && (
          <div className="date-chat-empty">
            <RizzPixelCat mood="curious" size={104} label="Lil Rizz is curious" />
            <p>Say hi to {first}.</p>
            <span>A simple question works better than a perfect line.</span>
          </div>
        )}

        {messages.map((message) =>
          message.from === "system" ? (
            <p key={message.id} className="date-msg-system">
              {message.body}
            </p>
          ) : (
            <div
              key={message.id}
              className={cn("date-bubble-row", message.from === "me" && "is-mine")}
            >
              {message.from === "them" && (
                <UserAvatar
                  src={partner.avatarUrl ?? undefined}
                  fallback={partner.name}
                  size={26}
                />
              )}
              <div className={cn("date-bubble", message.from === "me" ? "is-mine" : "is-theirs")}>
                <p>{message.body}</p>
                <time dateTime={new Date(message.at).toISOString()}>{chatTime(message.at)}</time>
              </div>
            </div>
          ),
        )}

        {partnerTyping && (
          <div className="date-bubble-row">
            <UserAvatar src={partner.avatarUrl ?? undefined} fallback={partner.name} size={26} />
            <div className="date-bubble is-theirs date-bubble--typing" aria-label={`${first} is typing`}>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="date-rizz">
        <div className="date-rizz__head">
          <RizzPixelCat mood={catMood} size={62} />
          <p className="date-rizz__bubble">{catBubble}</p>
          <button
            type="button"
            className={cn("date-rizz__toggle", quiet && !rizzOpen && "is-rescue")}
            onClick={onToggleRizz}
            aria-expanded={rizzOpen}
          >
            {rizzOpen ? "Hide" : quiet ? "Rescue me" : "Rizz lines"}
          </button>
        </div>

        {rizzOpen && (
          <div className="date-rizz__lines">
            <div className="date-rizz__ai">
              <div className="date-rizz__ai-head">
                <span className="date-rizz__ai-badge">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Rizz AI
                </span>
                {aiTip && <span className="date-rizz__ai-tip">{aiTip}</span>}
              </div>
              {aiLines.length > 0 ? (
                <>
                  <div className="date-rizz__list">
                    {aiLines.map((line) => (
                      <button
                        key={line}
                        type="button"
                        className="date-rizz-line date-rizz-line--ai"
                        onClick={() => onUseAiText(line)}
                      >
                        <span className="date-rizz-line__tone date-rizz-line__tone--ai">AI</span>
                        <span className="date-rizz-line__text">{line}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="date-rizz__refresh"
                    onClick={onAskAiLines}
                    disabled={aiLoading}
                  >
                    <RefreshCw
                      className={cn("h-3.5 w-3.5", aiLoading && "animate-spin")}
                      aria-hidden="true"
                    />
                    {aiLoading ? "Writing…" : "Another read"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="date-rizz__ai-btn"
                  onClick={onAskAiLines}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  {aiLoading ? "Reading the vibe…" : "Ask Rizz AI for a line"}
                </button>
              )}
            </div>
            <p className="date-rizz__hint">
              Or pick a classic line. Tap it, then make it yours.
            </p>
            <div className="date-rizz__list">
              {rizzLines.map((line) => (
                <button
                  key={`${line.tone}-${line.text}`}
                  type="button"
                  className="date-rizz-line"
                  onClick={() => onUseLine(line)}
                >
                  <span className={`date-rizz-line__tone date-rizz-line__tone--${line.tone.toLowerCase()}`}>
                    {line.tone}
                  </span>
                  <span className="date-rizz-line__text">{line.text}</span>
                </button>
              ))}
            </div>
            <button type="button" className="date-rizz__refresh" onClick={onRefreshLines}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              New lines
            </button>
          </div>
        )}
      </div>

      <form className="date-composer" onSubmit={onSubmit}>
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder={`Message ${first}…`}
          aria-label={`Message ${first}`}
          maxLength={500}
          autoComplete="off"
          enterKeyHint="send"
        />
        <button
          type="submit"
          className="date-composer__send"
          disabled={!draft.trim()}
          aria-label="Send message"
          onClick={(event) => {
            // The form's onSubmit handles Enter; this keeps pointer taps working
            // even if a browser does not submit a one-button form.
            if (!draft.trim()) return;
            event.preventDefault();
            onSend();
          }}
        >
          <Send className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

function SafetySheet({
  open,
  onOpenChange,
  partner,
  blocking,
  onBlock,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partner: DatePartner;
  blocking: boolean;
  onBlock: (kind: "report" | "block") => void | Promise<void>;
}) {
  const first = firstNameOf(partner.name);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        data-immersive="true"
        className="date-safety-sheet"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="font-display text-xl">Safety</SheetTitle>
          <SheetDescription>
            Blocking is saved to your account and you will never be matched with{" "}
            {first} again. A report is saved on this device. For urgent safety issues, email
            support@rizz.app.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex flex-col gap-2 pb-[max(env(safe-area-inset-bottom),0.5rem)]">
          <Button
            type="button"
            variant="destructive"
            className="h-12 justify-start gap-2 rounded-xl"
            disabled={blocking}
            onClick={() => {
              onOpenChange(false);
              void onBlock("report");
            }}
          >
            <Flag className="h-4 w-4" aria-hidden="true" />
            Report &amp; block {first}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 justify-start gap-2 rounded-xl"
            disabled={blocking}
            onClick={() => {
              onOpenChange(false);
              void onBlock("block");
            }}
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
            Block {first}
          </Button>
          <Button asChild variant="ghost" className="h-11 justify-start gap-2 rounded-xl">
            <a
              href={`mailto:support@rizz.app?subject=${encodeURIComponent(
                "RIZZ Date safety report",
              )}&body=${encodeURIComponent(
                `I need help with a date incident involving @${partner.username ?? partner.name} (ID: ${partner.id}).`,
              )}`}
            >
              Email support
            </a>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 justify-center rounded-xl"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
