import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cake,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Heart,
  MapPin,
  Mars,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Venus,
  VenusAndMars,
  type LucideIcon,
} from "lucide-react";
import { RizzPixelCat, type PixelCatMood } from "@/components/date/RizzPixelCat";
import { DateBackButton } from "@/components/date/DateBackButton";
import { cn } from "@/lib/utils";
import {
  DATE_CITIES,
  DATE_LOOKING_FOR_OPTIONS,
  DATE_VIBE_OPTIONS,
  type DateGender,
  type DateIntroProfile,
  type DateLookingFor,
} from "@/lib/date-roulette";

export type DateOnboardingStep =
  | "gender"
  | "age"
  | "city"
  | "into"
  | "vibe"
  | "profile";

const STEPS: DateOnboardingStep[] = ["gender", "age", "city", "into", "vibe", "profile"];
const AGE_MIN = 18;
const AGE_MAX = 80;

const GENDER_CARDS: Array<{
  id: DateGender | "self";
  label: string;
  blurb: string;
  Icon: LucideIcon;
  tone: "pink" | "blue" | "gold" | "lime";
}> = [
  { id: "female", label: "Woman", blurb: "She loves a good chat", Icon: Venus, tone: "pink" },
  { id: "male", label: "Man", blurb: "He keeps it cool", Icon: Mars, tone: "blue" },
  { id: "other", label: "Non-binary", blurb: "My vibe, my rules", Icon: VenusAndMars, tone: "gold" },
  { id: "self", label: "Self-describe", blurb: "Say it your way (optional)", Icon: Sparkles, tone: "lime" },
];

function tick() {
  try {
    navigator.vibrate?.(8);
  } catch {
    /* haptics are a nice extra, never required */
  }
}

/** The cat types its question after a short typing-dots beat. */
function useTypedLine(text: string, moodKey: string) {
  const [shown, setShown] = useState("");
  const [typing, setTyping] = useState(true);
  useEffect(() => {
    setShown("");
    setTyping(true);
    let interval = 0;
    const dotsTimer = window.setTimeout(() => {
      setTyping(false);
      let index = 0;
      interval = window.setInterval(() => {
        index += 1;
        setShown(text.slice(0, index));
        if (index >= text.length) window.clearInterval(interval);
      }, 18);
    }, 550);
    return () => {
      window.clearTimeout(dotsTimer);
      if (interval) window.clearInterval(interval);
    };
  }, [text, moodKey]);
  return { shown, typing };
}

export function DateOnboarding({
  initial,
  onDone,
  onExit,
}: {
  initial: DateIntroProfile;
  onDone: (profile: DateIntroProfile) => void;
  onExit: () => void;
}) {
  const [step, setStep] = useState<DateOnboardingStep>(
    initial.completed ? "profile" : "gender",
  );
  const [reaction, setReaction] = useState<{ mood: PixelCatMood; text: string } | null>(null);
  const reactionTimer = useRef(0);

  const [gender, setGender] = useState<DateGender | null>(initial.gender);
  const [genderSelf, setGenderSelf] = useState(initial.genderSelf ?? "");
  const [useSelfDescribe, setUseSelfDescribe] = useState(initial.gender === null && !!initial.genderSelf);
  const [age, setAge] = useState<number | null>(initial.age);
  const [underage, setUnderage] = useState(false);
  const [cityQuery, setCityQuery] = useState(
    initial.city ? `${initial.city}, ${initial.country ?? ""}`.trim() : "",
  );
  const [city, setCity] = useState(
    initial.city ? { name: initial.city, country: initial.country ?? "", flag: initial.flag ?? "" } : null,
  );
  const [locNote, setLocNote] = useState<string | null>(null);
  const [into, setInto] = useState<DateLookingFor | null>(initial.into);
  const [vibes, setVibes] = useState<string[]>(initial.vibes ?? []);
  const [bio, setBio] = useState(initial.bio ?? "");
  const [showGender, setShowGender] = useState(initial.showGender);
  const [showInto, setShowInto] = useState(initial.showInto);

  const react = (mood: PixelCatMood, text: string) => {
    window.clearTimeout(reactionTimer.current);
    setReaction({ mood, text });
    reactionTimer.current = window.setTimeout(() => setReaction(null), 2400);
  };

  const stepIndex = STEPS.indexOf(step);
  const isLast = step === "profile";

  const catMood: PixelCatMood = reaction?.mood ?? (step === "age" ? "thinking" : step === "into" ? "curious" : "idle");
  const question =
    step === "gender"
      ? "What's your gender?"
      : step === "age"
        ? "How old are you?"
        : step === "city"
          ? "Where are you from?"
          : step === "into"
            ? "Who are you into?"
            : step === "vibe"
              ? "What's your vibe?"
              : "Almost done — one photo check and one line.";
  const bubbleText = reaction?.text ?? question;
  const { shown, typing } = useTypedLine(bubbleText, `${step}-${reaction?.text ?? ""}`);

  const cityMatches = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return DATE_CITIES.slice(0, 8);
    return DATE_CITIES.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.country.toLowerCase().includes(q),
    ).slice(0, 8);
  }, [cityQuery]);

  const canContinue =
    step === "gender"
      ? gender !== null || useSelfDescribe
      : step === "age"
        ? age !== null && age >= AGE_MIN && !underage
        : step === "vibe"
          ? vibes.length >= 3
          : true;

  const goNext = () => {
    tick();
    if (step === "gender") {
      if (useSelfDescribe) {
        react("wink", genderSelf.trim() ? "Got it. Your words, always." : "No label? No problem. I respect that.");
      } else if (gender === "female") react("blush", "Nice to meet you. Okay, next tiny thing…");
      else if (gender === "male") react("wink", "Cool. Let's keep this quick and easy…");
      else react("proud", "Love it. Thanks for telling me straight…");
      setStep("age");
    } else if (step === "age") {
      if (age !== null && age < AGE_MIN) {
        setUnderage(true);
        react("shocked", "Whoa — hold on.");
        return;
      }
      react("proud", `${age}? Perfect. Adults only in here…`);
      setStep("city");
    } else if (step === "city") {
      react("curious", city ? `${city.name}? Great place to meet people from.` : "No worries — you can skip the city.");
      setStep("into");
    } else if (step === "into") {
      react(
        "wink",
        into === "notsay" || into === "figuring"
          ? "Totally fine. No label needed here."
          : "Got it. I'll keep that private unless you say otherwise.",
      );
      setStep("vibe");
    } else if (step === "vibe") {
      react("hype", `${vibes.length} vibes? Now we're talking.`);
      setStep("profile");
    }
  };

  const goBack = () => {
    tick();
    if (stepIndex <= 0) {
      onExit();
      return;
    }
    setStep(STEPS[stepIndex - 1]);
    setUnderage(false);
  };

  const finish = () => {
    tick();
    onDone({
      gender: useSelfDescribe ? null : gender,
      genderSelf: useSelfDescribe ? genderSelf.trim().slice(0, 40) || null : null,
      age,
      adultOk: age !== null && age >= AGE_MIN,
      city: city?.name ?? null,
      country: city?.country || null,
      flag: city?.flag || null,
      into,
      vibes: vibes.slice(0, 5),
      bio: bio.trim().slice(0, 160) || null,
      showGender,
      showInto,
      completed: true,
    });
  };

  const useMyLocation = () => {
    const note = (text: string) => setLocNote(text);
    if (!("geolocation" in navigator)) {
      note("Location is not available on this device. Pick your city below.");
      return;
    }
    note("Asking for your approximate location…");
    navigator.geolocation.getCurrentPosition(
      () => {
        note("I only get a rough area, not exact streets. Pick your city below to finish.");
        setCityQuery("");
      },
      () => note("No problem — pick your city below instead."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 },
    );
  };

  return (
    <div className="date-view date-view--onboarding">
      <div className="date-onboarding">
        <div className="date-onboarding__head">
          <DateBackButton onBack={goBack} label={stepIndex === 0 ? "Exit setup" : "Previous question"} />
          <div className="date-progress" role="progressbar" aria-valuenow={stepIndex + 1} aria-valuemin={1} aria-valuemax={STEPS.length} aria-label={`Question ${stepIndex + 1} of ${STEPS.length}`}>
            {STEPS.map((item, index) => (
              <span key={item} className={cn("date-progress__seg", index <= stepIndex && "is-on")} />
            ))}
          </div>
          <span className="date-onboarding__step">
            {stepIndex + 1}/{STEPS.length}
          </span>
        </div>

        <div className="date-onboarding__cat">
          <RizzPixelCat mood={catMood} size={132} label="Lil Rizz" />
          <div className="date-speech" aria-live="polite">
            {typing ? (
              <span className="date-speech__dots" aria-hidden="true">
                <span /><span /><span />
              </span>
            ) : (
              <p>{shown}</p>
            )}
          </div>
        </div>

        <div className="date-onboarding__answers" key={step}>
          {step === "gender" && (
            <>
              <h2 className="date-question__title">What's your gender?</h2>
              <p className="date-question__hint">Pick the one that feels most like you. You can hide this from other people.</p>
              <div className="date-gender-grid" role="group" aria-label="Gender">
                {GENDER_CARDS.map((option) => {
                  const active = option.id === "self" ? useSelfDescribe : !useSelfDescribe && gender === option.id;
                  const Icon = option.Icon;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={cn("date-gender-card", `date-gender-card--${option.tone}`, active && "is-active")}
                      aria-pressed={active}
                      onClick={() => {
                        tick();
                        if (option.id === "self") {
                          setUseSelfDescribe(true);
                        } else {
                          setUseSelfDescribe(false);
                          setGender(option.id as DateGender);
                        }
                        react("curious", option.id === "self" ? "Your words. I'm listening…" : "Got it…");
                      }}
                    >
                      <span className="date-gender-card__icon" aria-hidden="true">
                        <Icon className="h-8 w-8" strokeWidth={1.75} />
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
              {useSelfDescribe && (
                <label className="date-text-field">
                  <span>Describe yourself (optional)</span>
                  <input
                    type="text"
                    value={genderSelf}
                    maxLength={40}
                    placeholder="Your words, your call"
                    onChange={(event) => setGenderSelf(event.target.value)}
                  />
                </label>
              )}
              <VisibilityToggle
                label="Who can see this"
                value={showGender}
                onChange={setShowGender}
                note={showGender ? "Shown on your Date profile." : "Only you can see this. Hidden by default."}
              />
            </>
          )}

          {step === "age" && (
            <>
              <h2 className="date-question__title">
                <Cake className="h-6 w-6" aria-hidden="true" /> How old are you?
              </h2>
              <p className="date-question__hint">Rizz Date is adults only. You must be 18 or older — no way around it.</p>
              <div className="date-age-display" aria-live="polite">
                <span className="date-age-display__num">{age ?? "—"}</span>
                <span className="date-age-display__unit">years old</span>
              </div>
              <input
                type="range"
                className="date-age-range"
                min={13}
                max={AGE_MAX}
                step={1}
                value={age ?? 18}
                aria-label="Your age"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setAge(next);
                  setUnderage(next < AGE_MIN);
                }}
              />
              <div className="date-age-scale" aria-hidden="true">
                <span>13</span>
                <span>18+</span>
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
                      tick();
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
                    <strong>18+ only.</strong> I know, not fun. Rizz Date is for adults, so I can't let you in yet. Come back when you're 18 — I'll be here.
                  </span>
                </p>
              )}
              <p className="date-panel__fine">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Your age stays on this device. Nothing is posted to your profile.
              </p>
            </>
          )}

          {step === "city" && (
            <>
              <h2 className="date-question__title">
                <MapPin className="h-6 w-6" aria-hidden="true" /> Where are you from?
              </h2>
              <p className="date-question__hint">Your city helps me find nearby dates. Approximate only — never exact streets.</p>
              <label className="date-text-field">
                <span>City</span>
                <input
                  type="text"
                  value={cityQuery}
                  placeholder="Type to search cities"
                  onChange={(event) => {
                    setCityQuery(event.target.value);
                    setCity(null);
                  }}
                />
              </label>
              <button type="button" className="date-btn date-btn--ghost date-btn--small" onClick={useMyLocation}>
                <Globe className="h-4 w-4" aria-hidden="true" />
                Use my location (approximate)
              </button>
              {locNote && <p className="date-field__hint" role="status">{locNote}</p>}
              <div className="date-city-list" role="listbox" aria-label="Cities">
                {cityMatches.map((item) => {
                  const active = city?.name === item.name && city?.country === item.country;
                  return (
                    <button
                      key={`${item.name}-${item.country}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={cn("date-city-row", active && "is-active")}
                      onClick={() => {
                        tick();
                        setCity(item);
                        setCityQuery(`${item.name}, ${item.country}`);
                        react("curious", `${item.name}? Lovely.`);
                      }}
                    >
                      <span className="date-city-row__flag" aria-hidden="true">{item.flag}</span>
                      <span>
                        <strong>{item.name}</strong>
                        <span>{item.country}</span>
                      </span>
                      {active && <Check className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  );
                })}
                {cityMatches.length === 0 && <p className="date-field__hint">No match yet. Clear the search to browse.</p>}
              </div>
            </>
          )}

          {step === "into" && (
            <>
              <h2 className="date-question__title">
                <Heart className="h-6 w-6" aria-hidden="true" /> Who are you into?
              </h2>
              <p className="date-question__hint">Playful, not pushy. This stays hidden from other people unless you turn it on.</p>
              <div className="date-answer-list" role="group" aria-label="Who you are into">
                {DATE_LOOKING_FOR_OPTIONS.map((option) => {
                  const active = into === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={cn("date-answer-card", active && "is-active")}
                      aria-pressed={active}
                      onClick={() => {
                        tick();
                        setInto(option.id);
                        react("wink", option.id === "notsay" ? "Private is perfect." : "Got it, thanks.");
                      }}
                    >
                      <span>
                        <strong>{option.label}</strong>
                        <span>{option.blurb}</span>
                      </span>
                      {active && <Check className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              <VisibilityToggle
                label="Who can see this"
                value={showInto}
                onChange={setShowInto}
                note={showInto ? "Shown on your Date profile." : "Only you can see this. Hidden by default."}
              />
            </>
          )}

          {step === "vibe" && (
            <>
              <h2 className="date-question__title">What's your vibe?</h2>
              <p className="date-question__hint">Pick 3 to 5 tags. I use them to find people who actually match your energy.</p>
              <p className="date-vibe-count" aria-live="polite">
                {vibes.length}/5 picked{vibes.length < 3 ? ` — pick ${3 - vibes.length} more` : " — perfect"}
              </p>
              <div className="date-vibe-grid" role="group" aria-label="Vibe tags">
                {DATE_VIBE_OPTIONS.map((tag) => {
                  const active = vibes.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={cn("date-vibe-tag", active && "is-active")}
                      aria-pressed={active}
                      onClick={() => {
                        tick();
                        setVibes((prev) =>
                          active ? prev.filter((item) => item !== tag) : prev.length >= 5 ? prev : [...prev, tag],
                        );
                      }}
                    >
                      {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      {tag}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === "profile" && (
            <>
              <h2 className="date-question__title">Last bits — photo check + one line</h2>
              <p className="date-question__hint">
                Your RIZZ photo and name carry over from your profile. You can change them in Settings → Profile anytime.
              </p>
              <label className="date-text-field">
                <span>Your one-line bio (optional)</span>
                <input
                  type="text"
                  value={bio}
                  maxLength={160}
                  placeholder="Coffee first, small talk after."
                  onChange={(event) => setBio(event.target.value)}
                />
              </label>
              <div className="date-profile-summary">
                <p>
                  Gender: <strong>{useSelfDescribe ? genderSelf.trim() || "Self-described" : gender ?? "Not set"}</strong>
                  {showGender ? " · shown" : " · hidden"}
                </p>
                <p>
                  Age: <strong>{age ?? "—"}</strong> · City:{" "}
                  <strong>{city ? `${city.flag} ${city.name}` : "Not set"}</strong>
                </p>
                <p>
                  Into: <strong>{into ? DATE_LOOKING_FOR_OPTIONS.find((o) => o.id === into)?.label : "Not set"}</strong>
                  {showInto ? " · shown" : " · hidden"}
                </p>
                <p>
                  Vibe: <strong>{vibes.length ? vibes.join(", ") : "Not set"}</strong>
                </p>
              </div>
              <p className="date-panel__fine">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Every answer stays editable later in your profile.
              </p>
            </>
          )}
        </div>

        <div className="date-onboarding__foot">
          <span className="date-onboarding__foot-note">
            {step === "age" && underage ? "18+ only — no way around it." : "Answers save on this device."}
          </span>
          {isLast ? (
            <button type="button" className="date-btn date-btn--primary" onClick={finish} disabled={underage || age === null}>
              <Check className="h-5 w-5" aria-hidden="true" />
              Looks good — start
            </button>
          ) : (
            <button
              type="button"
              className="date-btn date-btn--primary"
              onClick={goNext}
              disabled={!canContinue}
            >
              {step === "gender" ? "Continue" : step === "vibe" ? "Continue" : "Next"}
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {stepIndex > 0 && (
          <button type="button" className="date-onboarding__back" onClick={goBack}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Back to previous question
          </button>
        )}
      </div>
    </div>
  );
}

function VisibilityToggle({
  label,
  value,
  onChange,
  note,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  note: string;
}) {
  return (
    <div className="date-visibility">
      <button
        type="button"
        className="date-visibility__btn"
        aria-pressed={value}
        onClick={() => {
          tick();
          onChange(!value);
        }}
      >
        {value ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
        <span>{label}</span>
        <span className="date-visibility__state">{value ? "Shown" : "Hidden"}</span>
      </button>
      <p className="date-field__hint">{note}</p>
    </div>
  );
}
