import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Coffee,
  FileText,
  Heart,
  Lightbulb,
  LoaderCircle,
  MessageCircle,
  MessageSquare,
  PhoneOff,
  Plus,
  ShieldCheck,
  SkipForward,
  Tag,
  UserCheck,
  Users,
  Video,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { RizzPixelCat, type PixelCatMood } from "@/components/date/RizzPixelCat";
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
  type DateIntent,
  type DateMode,
  type DatePartner,
} from "@/lib/date-roulette";

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || "them";
}

const INTENT_ICONS: Record<DateIntent, typeof Heart> = {
  serious: Heart,
  casual: Coffee,
  friends: Users,
  practice: MessageSquare,
};

export type DateLobbyProps = {
  self: DatePartner | null;
  adultOk: boolean;
  onAcceptAdult: () => void;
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

/**
 * The Date lobby: safety gate, quick setup, fast matching and the mutual
 * Ready check. Everything sits on pure AMOLED black with flat surfaces and
 * lucide icons; the date itself is rendered by DateRoom once both are ready.
 */
export function DateLobby({
  self,
  adultOk,
  onAcceptAdult,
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
}: DateLobbyProps) {
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    if (status !== "searching") return;
    const timer = window.setInterval(() => {
      setTipIndex((index) => (index + 1) % DATE_WAITING_TIPS.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [status]);

  const partnerFirst = partner ? firstNameOf(partner.name) : "them";
  const shared = self && partner ? sharedInterests(self, partner) : [];
  const partnerInterests = partner?.interests ?? [];
  const myInterests = self?.interests ?? [];
  const activeIntent = DATE_INTENT_OPTIONS.find((option) => option.id === intent);
  const activeMode = DATE_MODE_OPTIONS.find((option) => option.id === mode);
  const ModeIcon = mode === "video" ? Video : MessageCircle;
  const IntentIcon = INTENT_ICONS[intent];

  const blockedByCall = Boolean(inCallName);
  const showGate = !blockedByCall && !adultOk;
  const showSetup = !blockedByCall && adultOk && status === "idle";
  const showSearching = !blockedByCall && adultOk && status === "searching";
  const showReady = !blockedByCall && adultOk && status === "ready" && Boolean(partner);

  let heroMood: PixelCatMood = "curious";
  let heroLine = "Pick your lane. I'll find someone who is ready right now.";
  if (showGate) {
    heroMood = "listening";
    heroLine = "Quick check first: Rizz Date is 18+ only.";
  } else if (showSearching) {
    heroMood = "curious";
    heroLine = "Watching the queue for someone ready.";
  } else if (showReady) {
    heroMood = "hype";
    heroLine = "Found someone. Breathe, then tap Ready.";
  }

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

  return (
    <div className="date-lobby">
      <header className="date-topbar date-topbar--lobby">
        <button type="button" className="date-icon-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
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

      {showGate && (
        <div className="date-view date-view--center">
          <section className="date-panel date-panel--center">
            <span className="date-panel__icon" aria-hidden="true">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <p className="date-kicker">Before you start</p>
            <h2>Rizz Date is for adults 18+.</h2>
            <p className="date-panel__copy">
              Be kind. No pressure. You can leave, skip, block or report at any time.
            </p>
            <ul className="date-gate-list">
              <li>
                <span className="date-gate-list__icon" aria-hidden="true">
                  <UserCheck className="h-4 w-4" />
                </span>
                Both people tap Ready before a date starts.
              </li>
              <li>
                <span className="date-gate-list__icon" aria-hidden="true">
                  <Video className="h-4 w-4" />
                </span>
                Video dates use camera and mic. Text dates do not.
              </li>
              <li>
                <span className="date-gate-list__icon" aria-hidden="true">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                Chat and video are not recorded or saved.
              </li>
            </ul>
            <button type="button" className="date-btn date-btn--primary" onClick={onAcceptAdult}>
              <Check className="h-4 w-4" aria-hidden="true" />
              I'm 18 or older
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="date-panel__fine">
              Anyone under 18 must not use Rizz Date. Be respectful.
            </p>
          </section>
        </div>
      )}

      {showSetup && (
        <div className="date-view date-view--idle">
          <section className="date-intro" aria-label="Rizz Date">
            <p className="date-kicker">
              <span className="date-live-dot" aria-hidden="true" />
              Random dates · Real people
            </p>
            <h1 className="date-intro__title">
              Meet someone new,
              <span>right now.</span>
            </h1>
            <div className="date-intro__cat">
              <div className="date-cat-frame" aria-hidden="true">
                <RizzPixelCat mood={heroMood} size={188} />
              </div>
              <p className="date-cat-say">{heroLine}</p>
            </div>
          </section>

          <section className="date-panel date-panel--setup" aria-label="Date setup">
            <div className="date-field">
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
              <p className="date-field__hint">
                {mode === "video"
                  ? "Camera and mic turn on after both people tap Ready."
                  : "No camera or mic. Just chat."}
              </p>
            </div>

            <div className="date-field">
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
              <p className="date-field__hint">{activeIntent?.blurb}</p>
            </div>

            <div className="date-field">
              <p className="date-kicker">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                Your topics
              </p>
              {myInterests.length ? (
                <div className="date-chip-row">
                  {myInterests.slice(0, 6).map((interest) => (
                    <span key={interest} className="date-chip-tag">
                      {interest}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="date-interests__empty">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add interests in{" "}
                  <Link to="/settings/profile">Settings → Profile</Link> so shared topics show
                  up.
                </p>
              )}
            </div>

            <button
              type="button"
              className="date-btn date-btn--primary date-btn--start"
              onClick={onStart}
            >
              <ModeIcon className="h-5 w-5" aria-hidden="true" />
              Start matching
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="date-panel__fine">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              18+ only · Be kind · Leave anytime
            </p>
            <p className="date-panel__fine date-panel__fine--muted">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Rizz AI sends a private date report after the date.
            </p>
          </section>
        </div>
      )}

      {showSearching && (
        <div className="date-view date-view--center">
          <section className="date-search" role="status" aria-live="polite">
            <div className="date-search__radar" aria-hidden="true">
              <span className="date-search__orbit" />
              <span className="date-search__orbit date-search__orbit--inner" />
              <RizzPixelCat mood="curious" size={142} />
            </div>
            <p className="date-kicker">
              <LoaderCircle className="date-spin h-3.5 w-3.5" aria-hidden="true" />
              Finding someone · {dateModeLabel(mode)}
            </p>
            <h2 className="date-view__title">Looking for a date…</h2>
            <div className="date-search__meta">
              <span className="date-meta-chip">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {!connected
                  ? "Connecting to matchmaking…"
                  : online > 0
                    ? `${online} ${online === 1 ? "person is" : "people are"} waiting now`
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

      {showReady && partner && (
        <div className="date-view date-view--center">
          <section className="date-panel date-panel--ready date-panel--center">
            <p className="date-kicker">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Date found · {dateModeLabel(mode)}
            </p>
            <h2>{partnerFirst} is ready.</h2>

            <div className="date-ready-card">
              <div className="date-ready-avatars" aria-hidden="true">
                <UserAvatar
                  src={self?.avatarUrl ?? undefined}
                  fallback={self?.name ?? "You"}
                  size={52}
                />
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
                <strong>{partner.name}</strong>
                {partner.username && <span>@{partner.username}</span>}
                <div className="date-chip-row">
                  <span className="date-chip-tag date-chip-tag--soft">
                    {dateIntentLabel(intent)}
                  </span>
                  {shared.slice(0, 3).map((interest) => (
                    <span key={interest} className="date-chip-tag">
                      {interest}
                    </span>
                  ))}
                  {!shared.length &&
                    partnerInterests.slice(0, 2).map((interest) => (
                      <span key={interest} className="date-chip-tag date-chip-tag--soft">
                        {interest}
                      </span>
                    ))}
                </div>
              </div>
              {partner.bio && <p className="date-ready-bio">{partner.bio}</p>}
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
                  I'm ready
                </>
              )}
            </button>
            <button type="button" className="date-btn date-btn--ghost" onClick={onSkip}>
              <SkipForward className="h-4 w-4" aria-hidden="true" />
              Not for me — find someone else
            </button>
          </section>
        </div>
      )}

      {showSetup && activeMode && (
        <p className="sr-only" aria-live="polite">
          {activeMode.label} selected
        </p>
      )}
    </div>
  );
}

export default DateLobby;
