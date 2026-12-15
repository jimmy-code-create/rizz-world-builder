import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Cake,
  Check,
  Clock,
  Coffee,
  FileText,
  HandMetal,
  Heart,
  Lightbulb,
  LoaderCircle,
  MessageCircle,
  MessageSquare,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  UserCheck,
  Users,
  Video,
  X,
  Zap,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { RizzPixelCat, type PixelCatMood } from "@/components/date/RizzPixelCat";
import { DateBackButton } from "@/components/date/DateBackButton";
import { DateOnboarding } from "@/components/date/DateOnboarding";
import { DateProfileStats } from "@/components/date/DateProfileStats";
import { cn } from "@/lib/utils";
import "./date.css";
import type { DateLobbyRole, DateLobbyStatus } from "@/lib/use-date-lobby";
import {
  DATE_INTENT_OPTIONS,
  DATE_MODE_OPTIONS,
  DATE_WAITING_TIPS,
  dateIntentLabel,
  dateModeLabel,
  sharedInterests,
  type DateGender,
  type DateIntent,
  type DateIntroProfile,
  type DateMode,
  type DatePartner,
} from "@/lib/date-roulette";
import type { DateStats } from "@/lib/date-stats";

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || "them";
}

const INTENT_ICONS: Record<DateIntent, typeof Heart> = {
  serious: Heart,
  casual: Coffee,
  friends: Users,
  practice: MessageSquare,
};

const SEARCH_PHASES = [
  "Scanning the queue…",
  "Someone's warming up…",
  "Tuning the vibe radar…",
  "Checking who's ready right now…",
] as const;

const QUEUE_SILHOUETTES = [
  { left: "6%", top: "18%", delay: "0s", size: 0.8 },
  { left: "86%", top: "14%", delay: "-3s", size: 0.7 },
  { left: "10%", top: "62%", delay: "-6s", size: 0.9 },
  { left: "88%", top: "58%", delay: "-8s", size: 0.75 },
  { left: "24%", top: "8%", delay: "-5s", size: 0.65 },
  { left: "70%", top: "82%", delay: "-2s", size: 0.85 },
] as const;

function SilhouetteField() {
  return (
    <span className="date-search__queue-silhouettes" aria-hidden="true">
      {QUEUE_SILHOUETTES.map((item, index) => (
        <span
          key={index}
          className="date-silhouette"
          style={{
            left: item.left,
            top: item.top,
            animationDelay: item.delay,
            transform: `scale(${item.size})`,
          }}
        />
      ))}
    </span>
  );
}

function useCountUp(target: number) {
  const [value, setValue] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!target) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export type DateLobbyProps = {
  self: DatePartner | null;
  adultOk: boolean;
  introProfile: DateIntroProfile;
  onCompleteOnboarding: (profile: DateIntroProfile) => void;
  stats: DateStats;
  savedGender: DateGender | null;
  savedAge: number | null;
  inCallName: string | null;
  onLeaveCall: () => void;
  mode: DateMode;
  intent: DateIntent;
  onModeChange: (mode: DateMode) => void;
  onIntentChange: (intent: DateIntent) => void;
  status: DateLobbyStatus;
  partner: DatePartner | null;
  role: DateLobbyRole;
  readyMine: boolean;
  readyTheirs: boolean;
  theirsSeen: boolean;
  online: number;
  connected: boolean;
  onStart: () => void;
  onCancel: () => void;
  onReady: () => void;
  onSkip: () => void;
  onBack: () => void;
};

export function DateLobby(props: DateLobbyProps) {
  const {
    self,
    adultOk,
    introProfile,
    onCompleteOnboarding,
    stats,
    inCallName,
    onLeaveCall,
    mode,
    intent,
    onModeChange,
    onIntentChange,
    status,
    partner,
    role,
    readyMine,
    readyTheirs,
    theirsSeen,
    online,
    connected,
    onStart,
    onCancel,
    onReady,
    onSkip,
    onBack,
  } = props;

  const blockedByCall = Boolean(inCallName);
  const showOnboarding = !blockedByCall && (!adultOk || !introProfile.completed);
  const showSetup = !blockedByCall && adultOk && introProfile.completed && status === "idle";
  const showSearching = !blockedByCall && adultOk && status === "searching";
  const showReady = !blockedByCall && adultOk && status === "ready" && Boolean(partner);

  const [tipIndex, setTipIndex] = useState(0);
  const [phaseIndex, setPhaseIndex] = useState(0);

  useEffect(() => {
    if (status !== "searching") return;
    const tipTimer = window.setInterval(
      () => setTipIndex((i) => (i + 1) % DATE_WAITING_TIPS.length),
      3800,
    );
    const phaseTimer = window.setInterval(
      () => setPhaseIndex((i) => (i + 1) % SEARCH_PHASES.length),
      2600,
    );
    return () => {
      window.clearInterval(tipTimer);
      window.clearInterval(phaseTimer);
    };
  }, [status]);

  const partnerFirst = partner ? firstNameOf(partner.name) : "them";
  const shared = self && partner ? sharedInterests(self, partner) : [];
  const partnerTags = partner?.vibes?.length ? partner.vibes : (partner?.interests ?? []);
  const myTags = self?.vibes?.length ? self.vibes : (self?.interests ?? []);
  const activeIntent = DATE_INTENT_OPTIONS.find((o) => o.id === intent);
  const ModeIcon = mode === "video" ? Video : MessageCircle;
  const IntentIcon = INTENT_ICONS[intent];
  const compat = partner && self
    ? Math.min(
        98,
        Math.max(
          62,
          58 +
            shared.length * 9 +
            (partner.city && self.city && partner.city === self.city ? 12 : 0) +
            8,
        ),
      )
    : 0;
  const compatShown = useCountUp(showReady ? compat : 0);

  const heroMood: PixelCatMood = showReady ? "hype" : "curious";

  const statusLine = !partner
    ? ""
    : role === "host" && !theirsSeen
      ? `Sending the invite to ${partnerFirst}…`
      : readyMine && readyTheirs
        ? "Both ready — opening your date…"
        : readyMine
          ? `Waiting for ${partnerFirst} to tap Ready…`
          : readyTheirs
            ? `${partnerFirst} is ready. Tap Ready when you are.`
            : role === "guest"
              ? `${partnerFirst} invited you to a ${dateModeLabel(mode).toLowerCase()}. Tap Ready to join.`
              : "Both of you need to tap Ready before the date starts.";

  if (showOnboarding) {
    return (
      <div className="date-lobby">
        <DateOnboarding initial={introProfile} onDone={onCompleteOnboarding} onExit={onBack} />
      </div>
    );
  }

  return (
    <div className="date-lobby">
      <header className="date-topbar date-topbar--lobby">
        <DateBackButton onBack={onBack} label="Back" />
        <div className="date-topbar__brand">
          <span className="date-brand-mark" aria-hidden="true">
            <Heart className="h-4 w-4" />
          </span>
          <span>Rizz Date</span>
        </div>
        <span className="date-topbar__badge">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          18+
        </span>
      </header>

      {blockedByCall && (
        <div className="date-view date-view--center">
          <section className="date-panel date-panel--center">
            <span className="date-panel__icon" aria-hidden="true">
              <PhoneOff className="h-6 w-6" />
            </span>
            <p className="date-kicker">You're in a call</p>
            <h2>Leave “{inCallName}” first.</h2>
            <p className="date-panel__copy">
              Rizz Date needs your camera and mic for video dates. End the current call to
              start a date.
            </p>
            <button type="button" className="date-btn date-btn--primary" onClick={onLeaveCall}>
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              Leave call
            </button>
          </section>
        </div>
      )}

      {showSetup && self && (
        <div className="date-view date-view--idle">
          <div className="date-setup-choices">
            <div className="date-field" style={{ marginBottom: 0 }}>
              <p className="date-kicker">
                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                Date type
              </p>
              <div className="date-seg" role="group" aria-label="Date mode">
                {DATE_MODE_OPTIONS.map((option) => {
                  const active = mode === option.id;
                  const Icon = option.id === "video" ? Video : MessageCircle;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={cn("date-seg__btn", active && "is-active")}
                      aria-pressed={active}
                      onClick={() => onModeChange(option.id)}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{option.id === "video" ? "Video" : "Text"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="date-field" style={{ marginBottom: 0 }}>
              <p className="date-kicker">
                <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                Here for
              </p>
              <div className="date-intent-grid" role="group" aria-label="Date intent">
                {DATE_INTENT_OPTIONS.map((option) => {
                  const active = intent === option.id;
                  const Icon = INTENT_ICONS[option.id];
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={cn("date-intent", active && "is-active")}
                      aria-pressed={active}
                      onClick={() => onIntentChange(option.id)}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <section className="date-monkey" aria-label="Rizz Date">
            <p className="date-monkey__line">
              <span className="date-live-dot" aria-hidden="true" />
              {connected && online > 0
                ? `${online} online now — someone is ready.`
                : "Tap start and I'll find your date."}
            </p>
            <DateProfileStats self={self} stats={stats} />
            <div className="date-monkey__cat" aria-hidden="true">
              <RizzPixelCat mood={heroMood} size={150} />
            </div>
            <h1 className="date-monkey__title">Random date</h1>
            <p className="date-monkey__say">
              Pick your lane. I'll find someone who is ready right now.
            </p>
            <p className="date-monkey__meta">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              {mode === "video" ? "Video" : "Text"} · {activeIntent?.label}
              {introProfile.age ? ` · ${introProfile.age}` : ""}
              {self.city ? ` · ${self.flag ?? ""} ${self.city}` : ""}
            </p>
            <button
              type="button"
              className="date-btn date-btn--primary date-btn--start"
              onClick={onStart}
            >
              <ModeIcon className="h-5 w-5" aria-hidden="true" />
              Start matching
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {myTags.length > 0 && (
              <div className="date-chip-row date-monkey__tags" aria-label="Your vibe">
                {myTags.slice(0, 6).map((tag) => (
                  <span key={tag} className="date-chip-tag">
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <p className="date-panel__fine">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              18+ only · Be kind · Leave anytime
            </p>
            <p className="date-panel__fine date-panel__fine--muted">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Rizz AI sends a private date report after the date.
            </p>
            <p className="date-panel__fine">
              <Cake className="h-3.5 w-3.5" aria-hidden="true" />
              Gender, age, city and vibe answers are editable from your profile anytime.
            </p>
          </section>
        </div>
      )}

      {showSearching && self && (
        <div className="date-view date-view--center date-view--searching">
          <SilhouetteField />
          <section className="date-search date-search--v3" role="status" aria-live="polite">
            <p className="date-kicker">
              <LoaderCircle className="date-spin h-3.5 w-3.5" aria-hidden="true" />
              Searching · {dateModeLabel(mode)}
            </p>
            <div className="date-search__avatar-stage">
              <span className="date-search__pulse" aria-hidden="true" />
              <span className="date-search__pulse date-search__pulse--b" aria-hidden="true" />
              <span className="date-search__pulse date-search__pulse--c" aria-hidden="true" />
              <span className="date-search__avatar">
                <UserAvatar src={self.avatarUrl ?? undefined} fallback={self.name} size={128} />
              </span>
              <span className="date-search__cat-side" aria-hidden="true">
                <RizzPixelCat mood="curious" size={56} />
              </span>
            </div>
            <h2 className="date-view__title">Looking for a date…</h2>
            <p className="date-search__phase" aria-live="polite">
              {SEARCH_PHASES[phaseIndex]}
            </p>
            <p className="date-search__statsline">
              {!connected
                ? "Connecting to matchmaking…"
                : online > 0
                  ? `${online} online now · avg wait under a minute`
                  : "You're first in line · avg wait under a minute"}
            </p>
            <div className="date-search__profile-mini" aria-label="Your profile">
              <strong>
                {self.name}
                {self.age ? `, ${self.age}` : ""}
              </strong>
              <span>
                {[self.flag, self.city].filter(Boolean).join(" ") || "City not set"}
                {" · "}
                {dateIntentLabel(intent)}
                {myTags.length ? ` · ${myTags.slice(0, 3).join(", ")}` : ""}
              </span>
              <span>
                {stats.datesDone} dates · {stats.rank} · {stats.streakDays}d streak
              </span>
            </div>
            <div className="date-search__meta">
              <span className="date-meta-chip">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {!connected
                  ? "Connecting…"
                  : online > 0
                    ? `${online} waiting now`
                    : "You're first in line"}
              </span>
              <span className="date-meta-chip">
                <IntentIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {dateIntentLabel(intent)}
              </span>
            </div>
            <p className="date-search__tip">
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
              {DATE_WAITING_TIPS[tipIndex]}
            </p>
            <button type="button" className="date-btn date-btn--ghost" onClick={onCancel}>
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel search
            </button>
          </section>
        </div>
      )}

      {showReady && partner && self && (
        <div className="date-view date-view--center">
          <section className="date-panel date-panel--ready date-panel--center date-match-card">
            <p className="date-kicker">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Match found · {dateModeLabel(mode)}
            </p>
            <h2>{partnerFirst} is ready.</h2>
            <div className="date-ready-card">
              <div className="date-ready-avatars" aria-hidden="true">
                <UserAvatar src={self.avatarUrl ?? undefined} fallback={self.name} size={52} />
                <span className="date-ready-link">
                  <Heart className="h-4 w-4" />
                </span>
                <UserAvatar
                  src={partner.avatarUrl ?? undefined}
                  fallback={partner.name}
                  size={52}
                />
              </div>
              <div className="date-ready-info">
                <strong>
                  {partner.name}
                  {partner.age ? `, ${partner.age}` : ""}
                </strong>
                {partner.username && <span>@{partner.username}</span>}
                <div className="date-chip-row">
                  {partner.gender && (
                    <span className="date-chip-tag date-chip-tag--soft">
                      {partner.gender === "female"
                        ? "Female"
                        : partner.gender === "male"
                          ? "Male"
                          : "Other"}
                    </span>
                  )}
                  {[partner.flag, partner.city].some(Boolean) && (
                    <span className="date-chip-tag date-chip-tag--soft">
                      {[partner.flag, partner.city].filter(Boolean).join(" ")}
                    </span>
                  )}
                  <span className="date-chip-tag date-chip-tag--soft">
                    {dateIntentLabel(intent)}
                  </span>
                  {shared.slice(0, 3).map((tag) => (
                    <span key={tag} className="date-chip-tag">
                      {tag}
                    </span>
                  ))}
                  {!shared.length &&
                    partnerTags.slice(0, 2).map((tag) => (
                      <span key={tag} className="date-chip-tag date-chip-tag--soft">
                        {tag}
                      </span>
                    ))}
                </div>
              </div>
              {partner.bio && <p className="date-ready-bio">{partner.bio}</p>}
            </div>

            <div className="date-compat" aria-live="polite">
              <strong>{compatShown}%</strong>
              <span>Compatibility</span>
            </div>

            <p className="date-ready-line">{statusLine}</p>
            <div className="date-ready-status">
              <span className={cn("date-ready-chip", readyMine && "is-ready")}>
                {readyMine ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                You {readyMine ? "ready" : "not yet"}
              </span>
              <span className={cn("date-ready-chip", readyTheirs && "is-ready")}>
                {readyTheirs ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {partnerFirst} {readyTheirs ? "ready" : "not yet"}
              </span>
            </div>

            {mode === "video" && !readyMine && (
              <p className="date-panel__note">
                <Video className="h-4 w-4" aria-hidden="true" />
                After both tap Ready, video starts with camera and mic on. You can turn them
                off anytime.
              </p>
            )}
            {mode === "text" && !readyMine && (
              <p className="date-panel__note">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Text dates stay in the date room. No camera or mic is used.
              </p>
            )}

            <button
              type="button"
              className="date-btn date-btn--primary"
              onClick={onReady}
              disabled={readyMine}
            >
              {readyMine ? (
                <>
                  <LoaderCircle className="date-spin h-5 w-5" aria-hidden="true" />
                  {readyTheirs ? "Starting your date…" : `Waiting for ${partnerFirst}…`}
                </>
              ) : (
                <>
                  <Heart className="h-5 w-5" aria-hidden="true" />
                  Start chat
                </>
              )}
            </button>
            <button type="button" className="date-btn date-btn--ghost" onClick={onSkip}>
              <SkipForward className="h-4 w-4" aria-hidden="true" />
              Skip — find someone else
            </button>
            <p className="date-panel__fine">
              <HandMetal className="h-3.5 w-3.5" aria-hidden="true" />
              Keep it kind out there.
            </p>
            <p className="date-panel__fine">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              18+ only · Leave anytime · Report or block inside the date.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

export default DateLobby;
