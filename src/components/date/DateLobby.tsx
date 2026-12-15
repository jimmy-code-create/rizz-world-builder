import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Cake,
  Check,
  ChevronLeft,
  Clock,
  Coffee,
  Earth,
  FileText,
  HandMetal,
  Heart,
  Lightbulb,
  LoaderCircle,
  Mars,
  MessageCircle,
  MessageSquare,
  Orbit,
  PhoneOff,
  Plus,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Star,
  Telescope,
  UserCheck,
  Users,
  Venus,
  VenusAndMars,
  Video,
  X,
  Zap,
  type LucideIcon,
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
  type DateGender,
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

type IntroStep = "gender" | "age";

export type DateLobbyProps = {
  self: DatePartner | null;
  adultOk: boolean;
  onAcceptAdult: (info: { gender: DateGender; age: number }) => void;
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

const GENDER_OPTIONS: Array<{
  id: DateGender;
  label: string;
  blurb: string;
  Icon: LucideIcon;
  tone: "pink" | "blue" | "gold";
}> = [
  { id: "female", label: "Female", blurb: "She loves a good chat", Icon: Venus, tone: "pink" },
  { id: "male", label: "Male", blurb: "He keeps it cool", Icon: Mars, tone: "blue" },
  { id: "other", label: "Other", blurb: "My vibe, my rules", Icon: VenusAndMars, tone: "gold" },
];

const AGE_MIN = 18;
const AGE_MAX = 80;

const UNIVERSE_STARS = [
  { left: "8%", top: "12%", delay: "0s", size: 3 },
  { left: "18%", top: "30%", delay: "-1.2s", size: 2 },
  { left: "28%", top: "8%", delay: "-2.1s", size: 4 },
  { left: "38%", top: "22%", delay: "-0.6s", size: 2 },
  { left: "48%", top: "14%", delay: "-1.8s", size: 3 },
  { left: "58%", top: "26%", delay: "-2.6s", size: 2 },
  { left: "68%", top: "10%", delay: "-0.9s", size: 3 },
  { left: "78%", top: "24%", delay: "-1.5s", size: 2 },
  { left: "88%", top: "16%", delay: "-2.9s", size: 4 },
  { left: "12%", top: "44%", delay: "-0.4s", size: 2 },
  { left: "24%", top: "58%", delay: "-2.2s", size: 3 },
  { left: "33%", top: "70%", delay: "-1.1s", size: 2 },
  { left: "44%", top: "82%", delay: "-2.7s", size: 3 },
  { left: "55%", top: "68%", delay: "-0.8s", size: 2 },
  { left: "66%", top: "78%", delay: "-1.9s", size: 3 },
  { left: "76%", top: "62%", delay: "-2.4s", size: 2 },
  { left: "86%", top: "74%", delay: "-0.5s", size: 3 },
  { left: "92%", top: "42%", delay: "-1.4s", size: 2 },
  { left: "6%", top: "68%", delay: "-3s", size: 2 },
  { left: "50%", top: "6%", delay: "-1.6s", size: 2 },
] as const;

const SEARCH_PHASES = [
  "Scanning the whole universe…",
  "Tuning the vibe radar…",
  "Checking who's ready right now…",
  "Almost there, keep smiling…",
] as const;

/**
 * The Date lobby flow.
 *
 * First visit: a bold intro where Lil Rizz dances on the RIZZ DATE title,
 * then two short questions — gender, then age. The age answer must be 18 or
 * older; under 18 blocks the date. Returning adults skip straight to the
 * fast Monkey-style start screen. Searching shows a whole-universe scan,
 * then the mutual Ready check.
 */
export function DateLobby(props: DateLobbyProps) {
  const {
    self,
    adultOk,
    onAcceptAdult,
    savedGender,
    savedAge,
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
  const showIntro = !blockedByCall && !adultOk;
  const showSetup = !blockedByCall && adultOk && status === "idle";
  const showSearching = !blockedByCall && adultOk && status === "searching";
  const showReady = !blockedByCall && adultOk && status === "ready" && Boolean(partner);

  const [step, setStep] = useState<IntroStep>("gender");
  const [gender, setGender] = useState<DateGender | null>(savedGender);
  const [age, setAge] = useState<number | null>(savedAge);
  const [underage, setUnderage] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [phaseIndex, setPhaseIndex] = useState(0);

  useEffect(() => {
    setGender((current) => current ?? savedGender);
    setAge((current) => current ?? savedAge);
  }, [savedGender, savedAge]);

  useEffect(() => {
    if (status !== "searching") return;
    const tipTimer = window.setInterval(() => {
      setTipIndex((index) => (index + 1) % DATE_WAITING_TIPS.length);
    }, 3800);
    const phaseTimer = window.setInterval(() => {
      setPhaseIndex((index) => (index + 1) % SEARCH_PHASES.length);
    }, 2600);
    return () => {
      window.clearInterval(tipTimer);
      window.clearInterval(phaseTimer);
    };
  }, [status]);

  const partnerFirst = partner ? firstNameOf(partner.name) : "them";
  const shared = self && partner ? sharedInterests(self, partner) : [];
  const partnerInterests = partner?.interests ?? [];
  const myInterests = self?.interests ?? [];
  const activeIntent = DATE_INTENT_OPTIONS.find((option) => option.id === intent);
  const ModeIcon = mode === "video" ? Video : MessageCircle;
  const IntentIcon = INTENT_ICONS[intent];

  let heroMood: PixelCatMood = "curious";
  let heroLine = "Pick your lane. I'll find someone who is ready right now.";
  if (showSearching) {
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

  const commitAge = (nextAge: number) => {
    if (nextAge < AGE_MIN) {
      setAge(nextAge);
      setUnderage(true);
      return;
    }
    if (!gender) return;
    onAcceptAdult({ gender, age: nextAge });
  };

  const introProgress = step === "gender" ? 1 : 2;
  const myGenderLabel = gender === "female" ? "Female" : gender === "male" ? "Male" : gender ? "Other" : null;

  const setupChoices = (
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
  );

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

      {showIntro && (
        <div className="date-view date-view--intro">
          <div className="date-stars" aria-hidden="true">
            {UNIVERSE_STARS.map((star, index) => (
              <span
                key={index}
                className="date-star"
                style={{
                  left: star.left,
                  top: star.top,
                  width: star.size,
                  height: star.size,
                  animationDelay: star.delay,
                }}
              />
            ))}
          </div>

          <section className="date-intro" aria-live="polite">
            <div className="date-intro__cat" aria-hidden="true">
              <RizzPixelCat mood="celebrate" size={168} dance />
            </div>
            <h1 className="date-intro__title">
              RIZZ <span className="date-intro__title-accent">DATE</span>
            </h1>
            <p className="date-intro__say">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Lil Rizz found someone for you out there — quick, two tiny questions first.
            </p>

            <div className="date-intro__progress" aria-hidden="true">
              {[1, 2].map((n) => (
                <span key={n} className={cn("date-intro__dot", n <= introProgress && "is-on")} />
              ))}
            </div>
            <p className="date-intro__step-label">
              {step === "gender" ? "Question 1 of 2" : "Question 2 of 2"}
            </p>

            {step === "gender" && (
              <div className="date-question date-question--in">
                <h2 className="date-question__title">
                  <VenusAndMars className="h-6 w-6" aria-hidden="true" />
                  What's your gender?
                </h2>
                <p className="date-question__hint">Pick the one that feels most like you.</p>
                <div className="date-gender-grid" role="group" aria-label="Gender">
                  {GENDER_OPTIONS.map((option) => {
                    const active = gender === option.id;
                    const Icon = option.Icon;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={cn(
                          "date-gender-card",
                          `date-gender-card--${option.tone}`,
                          active && "is-active",
                        )}
                        aria-pressed={active}
                        onClick={() => setGender(option.id)}
                      >
                        <span className="date-gender-card__icon" aria-hidden="true">
                          <Icon className="h-9 w-9" />
                        </span>
                        <span className="date-gender-card__label">{option.label}</span>
                        <span className="date-gender-card__blurb">{option.blurb}</span>
                        {active && (
                          <span className="date-gender-card__check" aria-hidden="true">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="date-btn date-btn--primary date-btn--start"
                  disabled={!gender}
                  onClick={() => gender && setStep("age")}
                >
                  Continue
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            )}

            {step === "age" && (
              <div className="date-question date-question--in" key="age">
                <h2 className="date-question__title">
                  <Cake className="h-6 w-6" aria-hidden="true" />
                  How old are you?
                </h2>
                <p className="date-question__hint">
                  Rizz Date is adults only. You must be 18 or older.
                </p>

                <div className="date-age-display" aria-live="polite">
                  <span className="date-age-display__num">{age ?? "—"}</span>
                  <span className="date-age-display__unit">years old</span>
                </div>

                <input
                  type="range"
                  className="date-age-range"
                  min={AGE_MIN}
                  max={AGE_MAX}
                  step={1}
                  value={age ?? AGE_MIN}
                  aria-label="Your age"
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setAge(next);
                    if (next >= AGE_MIN) setUnderage(false);
                  }}
                />
                <div className="date-age-scale" aria-hidden="true">
                  <span>18</span>
                  <span>80</span>
                </div>

                <div className="date-age-quick" role="group" aria-label="Quick age pick">
                  {[18, 21, 25, 30, 40].map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={cn("date-age-chip", age === value && "is-active")}
                      aria-pressed={age === value}
                      onClick={() => {
                        setAge(value);
                        setUnderage(false);
                      }}
                    >
                      {value}
                    </button>
                  ))}
                </div>

                {underage && (
                  <p className="date-age-blocked" role="alert">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    <span>
                      <strong>18+ only.</strong> Rizz Date is for adults, so we can't let you
                      in yet. Come back when you're 18.
                    </span>
                  </p>
                )}

                <div className="date-question__actions">
                  <button
                    type="button"
                    className="date-btn date-btn--ghost"
                    onClick={() => {
                      setStep("gender");
                      setUnderage(false);
                    }}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </button>
                  <button
                    type="button"
                    className="date-btn date-btn--primary"
                    disabled={underage || age === null}
                    onClick={() => age !== null && commitAge(age)}
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                    I'm 18+ — start
                  </button>
                </div>
                <p className="date-panel__fine">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Your age stays on this device. Nothing is posted to your profile.
                </p>
              </div>
            )}

            {!underage && (
              <ul className="date-gate-list date-intro__list">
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
            )}
          </section>
        </div>
      )}

      {showSetup && (
        <div className="date-view date-view--idle">
          {setupChoices}

          <section className="date-monkey" aria-label="Rizz Date">
            <p className="date-monkey__line">
              <span className="date-live-dot" aria-hidden="true" />
              {connected && online > 0
                ? `${online} online now — someone is ready.`
                : "Tap start and I'll find your date."}
            </p>
            <div className="date-monkey__cat" aria-hidden="true">
              <RizzPixelCat mood={heroMood} size={150} />
            </div>
            <h1 className="date-monkey__title">Random date</h1>
            <p className="date-monkey__say">{heroLine}</p>
            <p className="date-monkey__meta">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              {mode === "video" ? "Video" : "Text"} · {activeIntent?.label}
              {myGenderLabel ? ` · ${myGenderLabel}` : ""}
              {age ? ` · ${age}` : ""}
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
            {myInterests.length > 0 && (
              <div className="date-chip-row date-monkey__tags" aria-label="Your topics">
                {myInterests.slice(0, 6).map((interest) => (
                  <span key={interest} className="date-chip-tag">
                    {interest}
                  </span>
                ))}
              </div>
            )}
            {myInterests.length === 0 && (
              <p className="date-monkey__fine">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add interests in <Link to="/settings/profile">Settings → Profile</Link> so shared
                topics show up.
              </p>
            )}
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
          <section className="date-search date-search--universe" role="status" aria-live="polite">
            <div className="date-stars" aria-hidden="true">
              {UNIVERSE_STARS.map((star, index) => (
                <span
                  key={index}
                  className="date-star"
                  style={{
                    left: star.left,
                    top: star.top,
                    width: star.size,
                    height: star.size,
                    animationDelay: star.delay,
                  }}
                />
              ))}
            </div>

            <div className="date-search__universe" aria-hidden="true">
              <span className="date-search__orbit date-search__orbit--outer" />
              <span className="date-search__orbit date-search__orbit--mid" />
              <span className="date-search__orbit date-search__orbit--inner" />
              <span className="date-search__planet date-search__planet--a">
                <Star className="h-4 w-4" />
              </span>
              <span className="date-search__planet date-search__planet--b">
                <Earth className="h-5 w-5" />
              </span>
              <span className="date-search__planet date-search__planet--c">
                <Rocket className="h-4 w-4" />
              </span>
              <RizzPixelCat mood="curious" size={150} dance />
            </div>

            <p className="date-kicker">
              <LoaderCircle className="date-spin h-3.5 w-3.5" aria-hidden="true" />
              Searching the universe · {dateModeLabel(mode)}
            </p>
            <h2 className="date-view__title">Looking for a date…</h2>
            <p className="date-search__phase" aria-live="polite">
              <Orbit className="h-4 w-4" aria-hidden="true" />
              {SEARCH_PHASES[phaseIndex]}
            </p>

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
              <span className="date-meta-chip">
                <Telescope className="h-3.5 w-3.5" aria-hidden="true" />
                {heroLine}
              </span>
            </div>

            <p className="date-search__tip">
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
              {DATE_WAITING_TIPS[tipIndex]}
            </p>

            <p className="date-search__dots" aria-hidden="true">
              <span />
              <span />
              <span />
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

            <p className="date-panel__fine">
              <HandMetal className="h-3.5 w-3.5" aria-hidden="true" />
              Keep it kind out there.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

export default DateLobby;
