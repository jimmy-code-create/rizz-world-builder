import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DateLobby } from "@/components/date/DateLobby";
import { DateRoom, type DateRoomExit } from "@/components/date/DateRoom";
import { RizzPixelCat } from "@/components/date/RizzPixelCat";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useVoiceCallContext } from "@/components/voice/VoiceCallProvider";
import { useAuth } from "@/lib/auth";
import { useDateLobby } from "@/lib/use-date-lobby";
import {
  confirmAdult,
  fetchBlockedUserIds,
  isAdultConfirmed,
  loadDateIntroProfile,
  loadDatePrefs,
  saveDateIntroProfile,
  saveDatePrefs,
  type DateGender,
  type DateIntent,
  type DateMatch,
  type DateMode,
  type DatePartner,
} from "@/lib/date-roulette";
import "@/components/date/date.css";

export const Route = createFileRoute("/_app/date")({
  head: () => ({
    meta: [
      { title: "Rizz Date · RIZZ" },
      {
        name: "description",
        content:
          "Meet someone new on Rizz Date. Random video or text dates with Lil Rizz, mutual Spark and built-in safety.",
      },
    ],
  }),
  component: DatePage,
});

function DatePage() {
  const { user, profile } = useAuth();
  const { call, leaveCall } = useVoiceCallContext();
  const navigate = useNavigate();

  const initialPrefs = useMemo(() => loadDatePrefs(), []);
  const initialIntro = useMemo(() => loadDateIntroProfile(), []);
  const [adultOk, setAdultOk] = useState<boolean>(
    () => initialIntro.adultOk || isAdultConfirmed(),
  );
  const [savedGender, setSavedGender] = useState<DateGender | null>(initialIntro.gender);
  const [savedAge, setSavedAge] = useState<number | null>(initialIntro.age);
  const [mode, setMode] = useState<DateMode>(initialPrefs.mode);
  const [intent, setIntent] = useState<DateIntent>(initialPrefs.intent);
  const [blockedIds, setBlockedIds] = useState<Set<string>>(() => new Set());
  const [activeMatch, setActiveMatch] = useState<DateMatch | null>(null);
  const [autoSearch, setAutoSearch] = useState(false);
  const closingRef = useRef(false);

  const self: DatePartner | null = useMemo(() => {
    if (!user || !profile) return null;
    return {
      id: user.id,
      name: profile.display_name?.trim() || profile.username?.trim() || "Someone",
      username: profile.username ?? null,
      avatarUrl: profile.avatar_url ?? null,
      interests: Array.isArray(profile.interests) ? profile.interests.slice(0, 8) : [],
      bio: profile.bio ?? null,
      gender: savedGender,
      age: savedAge,
    };
  }, [user, profile, savedGender, savedAge]);

  const reloadBlocked = useCallback(async () => {
    if (!user?.id) return;
    try {
      setBlockedIds(await fetchBlockedUserIds(user.id));
    } catch (error) {
      // Blocking is also enforced through the live handshake, so a failed
      // refresh must not lock the person out of the lobby.
      console.debug("Could not refresh date block list", error);
    }
  }, [user?.id]);

  useEffect(() => {
    void reloadBlocked();
  }, [reloadBlocked]);

  // Coming back from a date refreshes the list: someone may have blocked us
  // while the date was running.
  useEffect(() => {
    if (!activeMatch) void reloadBlocked();
  }, [activeMatch, reloadBlocked]);

  const inCallName = call
    ? call.channelName || (call.kind === "live" ? "Live" : "Voice call")
    : null;
  const lobbyEnabled = adultOk && Boolean(self) && !activeMatch && !call;

  const lobby = useDateLobby({
    self,
    mode,
    intent,
    blockedIds,
    enabled: lobbyEnabled,
    onMatched: (match) => {
      setAutoSearch(false);
      setActiveMatch(match);
    },
  });

  // "Find another date" returns from the room straight into the queue.
  useEffect(() => {
    if (!autoSearch) return;
    if (!adultOk || activeMatch || call) return;
    setAutoSearch(false);
    lobby.start();
  }, [autoSearch, adultOk, activeMatch, call, lobby]);

  const acceptAdult = (info: { gender: DateGender; age: number }) => {
    confirmAdult();
    saveDateIntroProfile({ gender: info.gender, age: info.age, adultOk: true });
    setSavedGender(info.gender);
    setSavedAge(info.age);
    setAdultOk(true);
  };

  const changeMode = (next: DateMode) => {
    setMode(next);
    saveDatePrefs({ mode: next, intent });
  };

  const changeIntent = (next: DateIntent) => {
    setIntent(next);
    saveDatePrefs({ mode, intent: next });
  };

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      void navigate({ to: "/feed" });
    }
  };

  const handleSheetOpenChange = (open: boolean) => {
    if (open || closingRef.current) return;
    closingRef.current = true;
    handleBack();
  };

  const handleRoomExit = (exitMode: DateRoomExit) => {
    setActiveMatch(null);
    if (exitMode === "requeue") setAutoSearch(true);
  };

  const handleBlocked = (partnerId: string) => {
    setBlockedIds((previous) => {
      if (previous.has(partnerId)) return previous;
      const next = new Set(previous);
      next.add(partnerId);
      return next;
    });
  };

  const openDm = (partnerId: string) => {
    void navigate({ to: "/dm/$userId", params: { userId: partnerId } });
  };

  return (
    <Sheet open onOpenChange={handleSheetOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        data-immersive="true"
        className="date-sheet"
        aria-describedby={undefined}
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Rizz Date</SheetTitle>
          <SheetDescription>Random video and text dates with Lil Rizz.</SheetDescription>
        </SheetHeader>
        <div data-immersive="true" className="date-root">
          {!self ? (
            <div className="date-loading">
              <RizzPixelCat mood="sleepy" size={124} label="Lil Rizz is waiting" />
              <p>Getting your date profile ready…</p>
            </div>
          ) : activeMatch ? (
            <DateRoom
              key={activeMatch.offerId}
              match={activeMatch}
              onExit={handleRoomExit}
              onOpenDm={openDm}
              onBlocked={handleBlocked}
            />
          ) : (
            <DateLobby
              self={self}
              adultOk={adultOk}
              onAcceptAdult={acceptAdult}
              savedGender={savedGender}
              savedAge={savedAge}
              inCallName={inCallName}
              onLeaveCall={leaveCall}
              mode={mode}
              intent={intent}
              onModeChange={changeMode}
              onIntentChange={changeIntent}
              status={lobby.status}
              partner={lobby.partner}
              role={lobby.role}
              readyMine={lobby.readyMine}
              readyTheirs={lobby.readyTheirs}
              theirsSeen={lobby.theirsSeen}
              online={lobby.online}
              connected={lobby.connected}
              onStart={lobby.start}
              onCancel={lobby.cancel}
              onReady={lobby.markReady}
              onSkip={lobby.skip}
              onBack={handleBack}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
