import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Heart,
  MessageCircle,
  ShieldAlert,
  Sparkles,
  Video,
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
 * The Date lobby: safety gate, setup, searching and the mutual Ready check.
 * The date itself is rendered by DateRoom once both people tap Ready.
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
    }, 3600);
    return () => window.clearInterval(timer);
  }, [status]);

  const partnerFirst = partner ? firstNameOf(partner.name) : "them";
  const shared = self && partner ? sharedInterests(self, partner) : [];
  const partnerInterests = partner?.interests ?? [];
  const myInterests = self?.interests ?? [];

  const blockedByCall = Boolean(inCallName);
  const showGate = !blockedByCall && !adultOk;
  const showSetup = !blockedByCall && adultOk && status === "idle";
  const showSearching = !blockedByCall && adultOk && status === "searching";
  const showReady = !blockedByCall && adultOk && status === "ready" && Boolean(partner);

  let heroMood: PixelCatMood = "curious";
  let heroLine = "Pick a lane. A question beats a perfect line.";
  if (blockedByCall) {
    heroMood = "sleepy";
    heroLine = "Finish your current call first, then come back.";
  } else if (showGate) {
    heroMood = "listening";
    heroLine = "Quick check first: Rizz Date is 18+ only.";
  } else if (showSearching) {
    heroMood = "curious";
    heroLine = !connected
      ? "Waking up matchmaking…"
      : online > 0
        ? "Scanning the room for someone ready…"
        : "You're first in line. Hang tight.";
  } else if (showReady) {
    heroMood = "hype";
    heroLine = "Date found! Breathe, then tap Ready.";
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
              : `Both of you need to tap Ready before the date starts.`;

  return (
    <div className="date-lobby">
      <header className="date-topbar date-topbar--lobby">
        <button
          type="button"
          className="date-topbar__back"
          onClick={onBack}
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="date-topbar__brand date-topbar__brand--lobby">
          <Heart className="h-4 w-4" aria-hidden="true" />
          <span>Rizz Date</span>
        </span>
        <span className="date-topbar__badge">18+ only</span>
      </header>

      <div className="date-lobby__grid">
        <section className="date-hero" aria-label="About Rizz Date">
          <p className="date-kicker">Random matching · Real people</p>
          <h1 className="date-hero__title">
            Skip the small talk.
            <span>Meet someone new.</span>
          </h1>
          <p className="date-hero__copy">
            One tap matches you with someone who is also ready. Pick video or text. Both of you
            tap Ready before the date starts.
          </p>

          <div className="date-hero__cat">
            <div className="date-hero__cat-stage" aria-hidden="true">
              <span className="date-hero__cat-glow" />
              <span className="date-hero__pixel date-hero__pixel--a" />
              <span className="date-hero__pixel date-hero__pixel--b" />
              <span className="date-hero__pixel date-hero__pixel--c" />
              <RizzPixelCat mood={heroMood} size={224} />
            </div>
            <p className="date-cat-bubble date-hero__bubble">{heroLine}</p>
          </div>

          <ul className="date-hero__points">
            <li>
              <span>
                <Video className="h-4 w-4" aria-hidden="true" />
              </span>
              Video or text dates, built-in chat
            </li>
            <li>
              <span>
                <Heart className="h-4 w-4" aria-hidden="true" />
              </span>
              Mutual Spark opens a DM. One tap stays private
            </li>
            <li>
              <span>
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              </span>
              Skip, end, block or report at any time
            </li>
          </ul>
        </section>

        <section className="date-panel-wrap" aria-live="polite">
          {blockedByCall && (
            <div className="date-panel date-panel--gate">
              <span className="date-panel__icon">
                <Video className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="date-kicker">You're in a call</p>
              <h2>Leave “{inCallName}” first.</h2>
              <p className="date-panel__copy">
                Rizz Date needs your camera and mic for video dates, so it can't run during
                another call.
              </p>
              <button type="button" className="date-btn date-btn--primary" onClick={onLeaveCall}>
                Leave call
              </button>
            </div>
          )}

          {showGate && (
            <div className="date-panel date-panel--gate">
              <span className="date-panel__icon">
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="date-kicker">Before you start</p>
              <h2>Rizz Date is for adults 18+.</h2>
              <p className="date-panel__copy">
                Be kind. No pressure. You can leave, skip, block or report at any time.
              </p>
              <ul className="date-gate-list">
                <li>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Both people tap Ready before a date starts.
                </li>
                <li>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Video dates use your camera and mic. Text dates do not.
                </li>
                <li>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Date chat and video are not recorded or saved.
                </li>
              </ul>
              <button type="button" className="date-btn date-btn--primary" onClick={onAcceptAdult}>
                I'm 18 or older — continue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <p className="date-panel__fine">
                By continuing you agree to be respectful. Anyone under 18 must not use Rizz Date.
              </p>
            </div>
          )}

          {showSetup && (
            <div className="date-panel">
              <p className="date-kicker">Step 1 · Pick your date</p>
              <h2>How do you want to meet?</h2>
              <div className="date-mode-grid" role="group" aria-label="Date mode">
                {DATE_MODE_OPTIONS.map((option) => {
                  const active = mode === option.id;
                  const Icon = option.id === "video" ? Video : MessageCircle;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={cn("date-mode", active && "is-active")}
                      aria-pressed={active}
                      onClick={() => onModeChange(option.id)}
                    >
                      <span className="date-mode__icon">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="date-mode__label">{option.label}</span>
                      <span className="date-mode__blurb">{option.blurb}</span>
                    </button>
                  );
                })}
              </div>
              {mode === "video" && (
                <p className="date-panel__note">
                  <Video className="h-4 w-4" aria-hidden="true" />
                  After you both tap Ready, your camera and mic turn on. You can turn them off
                  anytime.
                </p>
              )}

              <p className="date-kicker date-kicker--spaced">Step 2 · What are you here for?</p>
              <div className="date-intent-grid" role="group" aria-label="Date intent">
                {DATE_INTENT_OPTIONS.map((option) => {
                  const active = intent === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={cn("date-intent", active && "is-active")}
                      aria-pressed={active}
                      onClick={() => onIntentChange(option.id)}
                    >
                      <span className="date-intent__label">{option.label}</span>
                      <small>{option.blurb}</small>
                    </button>
                  );
                })}
              </div>

              <div className="date-interests">
                <p className="date-kicker">Your interests</p>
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
                    Add interests in{" "}
                    <Link to="/settings/profile">Settings → Profile</Link> so shared topics show
                    up in your date.
                  </p>
                )}
              </div>

              <button
                type="button"
                className="date-btn date-btn--primary date-btn--start"
                onClick={onStart}
              >
                <Heart className="h-5 w-5" aria-hidden="true" />
                Start dating
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <p className="date-panel__fine">
                By starting you agree to be kind and respectful. 18+ only.
              </p>
            </div>
          )}

          {showSearching && (
            <div className="date-panel date-panel--searching" role="status" aria-live="polite">
              <p className="date-kicker">Searching · {dateModeLabel(mode)}</p>
              <h2>Looking for someone…</h2>

              <div className="date-search" aria-hidden="true">
                <span className="date-search__ring date-search__ring--a" />
                <span className="date-search__ring date-search__ring--b" />
                <span className="date-search__ring date-search__ring--c" />
                <RizzPixelCat mood="curious" size={148} />
              </div>

              <p className="date-search__count">
                {!connected
                  ? "Connecting to matchmaking…"
                  : online > 0
                    ? `${online} ${online === 1 ? "person is" : "people are"} waiting now`
                    : "You're first in line. Keep this screen open."}
              </p>
              <p className="date-search__meta">
                {dateIntentLabel(intent)} · {dateModeLabel(mode)}
              </p>
              <p className="date-search__tip">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {DATE_WAITING_TIPS[tipIndex]}
              </p>
              <button type="button" className="date-btn date-btn--ghost" onClick={onCancel}>
                Cancel search
              </button>
            </div>
          )}

          {showReady && partner && (
            <div className="date-panel date-panel--ready">
              <p className="date-kicker">Date found · {dateModeLabel(mode)}</p>
              <h2>{partnerFirst} is ready to meet.</h2>

              <div className="date-ready-card">
                <div className="date-ready-avatars" aria-hidden="true">
                  <UserAvatar src={self?.avatarUrl ?? undefined} fallback={self?.name ?? "You"} size={54} />
                  <span className="date-ready-link">
                    <Heart className="h-4 w-4" />
                  </span>
                  <UserAvatar
                    src={partner.avatarUrl ?? undefined}
                    fallback={partner.name}
                    size={54}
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
                  <span className="date-ready-dot" aria-hidden="true" />
                  You {readyMine ? "· Ready" : "· Not yet"}
                </span>
                <span className={cn("date-ready-chip", readyTheirs && "is-ready")}>
                  <span className="date-ready-dot" aria-hidden="true" />
                  {partnerFirst} {readyTheirs ? "· Ready" : "· Not yet"}
                </span>
              </div>

              {mode === "video" && !readyMine && (
                <p className="date-panel__note">
                  <Video className="h-4 w-4" aria-hidden="true" />
                  After both people tap Ready, video starts with your camera and mic on. You can
                  turn them off anytime.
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
                    <Check className="h-5 w-5" aria-hidden="true" />
                    {readyTheirs ? "Starting your date…" : `Ready — waiting for ${partnerFirst}…`}
                  </>
                ) : (
                  <>
                    <Heart className="h-5 w-5" aria-hidden="true" />
                    I'm ready
                  </>
                )}
              </button>
              <button type="button" className="date-btn date-btn--ghost" onClick={onSkip}>
                Not for me — find someone else
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default DateLobby;
