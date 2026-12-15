import { cn } from "@/lib/utils";
import "./rizz-pixel-cat.css";

export type PixelCatMood =
  | "idle"
  | "curious"
  | "listening"
  | "thinking"
  | "blush"
  | "hype"
  | "awkward"
  | "celebrate"
  | "sleepy";

/**
 * Lil Rizz, the RIZZ DATE mascot.
 *
 * Drawn as blocky SVG rectangles (no image download, no sprite sheet) so every
 * mood is crisp on any screen and the animations cost almost nothing. Colours
 * live in `date.css` as `--pc-*` tokens on `.pixel-cat`.
 */
export function RizzPixelCat({
  mood = "idle",
  size = 96,
  className,
  label,
}: {
  mood?: PixelCatMood;
  size?: number;
  className?: string;
  /** Un-hides the cat for screen readers. Decorative by default. */
  label?: string;
}) {
  const hidden = !label;
  const openEyes = mood === "idle" || mood === "curious" || mood === "listening" || mood === "thinking" || mood === "awkward";
  const happyEyes = mood === "blush" || mood === "celebrate";
  const starEyes = mood === "hype";
  const sleepyEyes = mood === "sleepy";
  const blush = mood === "blush" || mood === "hype" || mood === "celebrate" || mood === "listening";
  const openMouth = mood === "hype" || mood === "celebrate";
  const flatMouth = mood === "awkward" || mood === "sleepy";
  const pupilShift =
    mood === "curious"
      ? "translate(0 -2)"
      : mood === "thinking"
        ? "translate(1 -2)"
        : mood === "awkward"
          ? "translate(-2 1)"
          : undefined;

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cn("pixel-cat", className)}
      data-mood={mood}
      role={hidden ? undefined : "img"}
      aria-label={hidden ? undefined : label}
      aria-hidden={hidden || undefined}
      focusable="false"
    >
      <g className="pc-float">
        {/* Tail sits behind the body and swishes from its base. */}
        <g className="pc-tail">
          <rect x="44" y="44" width="8" height="4" fill="var(--pc-body)" />
          <rect x="50" y="40" width="6" height="4" fill="var(--pc-body)" />
          <rect x="54" y="32" width="4" height="8" fill="var(--pc-body)" />
          <rect x="54" y="28" width="4" height="4" fill="var(--pc-pink)" />
        </g>

        {/* Torso and feet */}
        <rect x="22" y="45" width="20" height="13" fill="var(--pc-body)" />
        <rect x="26" y="49" width="12" height="7" fill="var(--pc-sheen)" opacity="0.45" />
        <rect x="17" y="54" width="13" height="6" fill="var(--pc-body)" />
        <rect x="34" y="54" width="13" height="6" fill="var(--pc-body)" />
        <rect x="21" y="56" width="2" height="4" fill="var(--pc-sheen)" />
        <rect x="41" y="56" width="2" height="4" fill="var(--pc-sheen)" />
        <rect x="17" y="58" width="4" height="2" fill="var(--pc-pink)" />
        <rect x="43" y="58" width="4" height="2" fill="var(--pc-pink)" />

        {/* Collar and lime tag */}
        <rect x="22" y="43" width="20" height="3" fill="var(--pc-lime)" />
        <rect x="29" y="45" width="6" height="5" fill="var(--pc-gold)" />
        <rect x="31" y="46" width="2" height="2" fill="var(--pc-sign-bg)" />

        {/* Ears */}
        <g className="pc-ear pc-ear--left">
          <rect x="10" y="6" width="4" height="4" fill="var(--pc-body)" />
          <rect x="10" y="10" width="6" height="4" fill="var(--pc-body)" />
          <rect x="10" y="14" width="12" height="4" fill="var(--pc-body)" />
          <rect x="14" y="10" width="4" height="4" fill="var(--pc-pink)" />
          <rect x="14" y="14" width="4" height="4" fill="var(--pc-pink)" />
        </g>
        <g className="pc-ear pc-ear--right">
          <rect x="50" y="6" width="4" height="4" fill="var(--pc-body)" />
          <rect x="48" y="10" width="6" height="4" fill="var(--pc-body)" />
          <rect x="42" y="14" width="12" height="4" fill="var(--pc-body)" />
          <rect x="46" y="10" width="4" height="4" fill="var(--pc-pink)" />
          <rect x="46" y="14" width="4" height="4" fill="var(--pc-pink)" />
        </g>

        {/* Head shape */}
        <rect x="18" y="12" width="28" height="4" fill="var(--pc-body)" />
        <rect x="14" y="16" width="36" height="4" fill="var(--pc-body)" />
        <rect x="12" y="20" width="40" height="18" fill="var(--pc-body)" />
        <rect x="14" y="38" width="36" height="4" fill="var(--pc-body)" />
        <rect x="18" y="42" width="28" height="2" fill="var(--pc-body)" />
        {/* Tiny fur tuft */}
        <rect x="25" y="9" width="4" height="3" fill="var(--pc-body)" />
        <rect x="31" y="8" width="4" height="4" fill="var(--pc-body)" />
        <rect x="36" y="10" width="3" height="3" fill="var(--pc-body)" />

        {/* Whiskers */}
        <rect x="2" y="31" width="10" height="2" fill="var(--pc-whisker)" />
        <rect x="5" y="36" width="7" height="2" fill="var(--pc-whisker)" />
        <rect x="52" y="31" width="10" height="2" fill="var(--pc-whisker)" />
        <rect x="52" y="36" width="7" height="2" fill="var(--pc-whisker)" />

        {/* Blush */}
        {blush && (
          <g className="pc-blush" fill="var(--pc-blush)">
            <rect x="14" y="35" width="7" height="3" />
            <rect x="43" y="35" width="7" height="3" />
          </g>
        )}

        {/* Eyes */}
        {openEyes && (
          <g className="pc-eyes pc-eyes--open">
            <g className="pc-eye-blink">
              <g transform={pupilShift}>
                <rect x="16" y="23" width="12" height="11" fill="var(--pc-eye-socket)" />
                <rect x="18" y="25" width="8" height="8" fill="var(--pc-eye)" />
                <rect x="20" y="27" width="4" height="4" fill="var(--pc-pupil)" />
                <rect x="23" y="25" width="2" height="2" fill="var(--pc-shine)" />
                <rect x="18" y="31" width="4" height="2" fill="var(--pc-eye-deep)" />

                <rect x="36" y="23" width="12" height="11" fill="var(--pc-eye-socket)" />
                <rect x="38" y="25" width="8" height="8" fill="var(--pc-eye)" />
                <rect x="40" y="27" width="4" height="4" fill="var(--pc-pupil)" />
                <rect x="40" y="25" width="2" height="2" fill="var(--pc-shine)" />
                <rect x="42" y="31" width="4" height="2" fill="var(--pc-eye-deep)" />
              </g>
            </g>
            {mood === "thinking" && (
              <g fill="var(--pc-brow)">
                <rect x="16" y="20" width="10" height="2" />
                <rect x="38" y="18" width="10" height="2" />
              </g>
            )}
            {mood === "awkward" && (
              <g fill="var(--pc-brow)">
                <rect x="16" y="20" width="8" height="2" />
                <rect x="40" y="20" width="8" height="2" />
              </g>
            )}
          </g>
        )}

        {happyEyes && (
          <g className="pc-eyes pc-eyes--happy" fill="var(--pc-eye)">
            <rect x="17" y="30" width="2" height="3" />
            <rect x="19" y="28" width="2" height="3" />
            <rect x="21" y="26" width="4" height="3" />
            <rect x="25" y="28" width="2" height="3" />
            <rect x="27" y="30" width="2" height="3" />

            <rect x="35" y="30" width="2" height="3" />
            <rect x="37" y="28" width="2" height="3" />
            <rect x="39" y="26" width="4" height="3" />
            <rect x="43" y="28" width="2" height="3" />
            <rect x="45" y="30" width="2" height="3" />
          </g>
        )}

        {starEyes && (
          <g className="pc-eyes pc-eyes--star" fill="var(--pc-eye)">
            <g className="pc-star pc-star--left">
              <rect x="21" y="22" width="2" height="4" />
              <rect x="21" y="30" width="2" height="4" />
              <rect x="17" y="26" width="4" height="2" />
              <rect x="23" y="26" width="4" height="2" />
              <rect x="20" y="25" width="4" height="4" fill="var(--pc-shine)" />
            </g>
            <g className="pc-star pc-star--right">
              <rect x="41" y="22" width="2" height="4" />
              <rect x="41" y="30" width="2" height="4" />
              <rect x="37" y="26" width="4" height="2" />
              <rect x="43" y="26" width="4" height="2" />
              <rect x="40" y="25" width="4" height="4" fill="var(--pc-shine)" />
            </g>
          </g>
        )}

        {sleepyEyes && (
          <g className="pc-eyes pc-eyes--sleepy" fill="var(--pc-face-hi)">
            <rect x="17" y="28" width="10" height="2" />
            <rect x="19" y="30" width="6" height="2" />
            <rect x="37" y="28" width="10" height="2" />
            <rect x="39" y="30" width="6" height="2" />
          </g>
        )}

        {/* Nose */}
        <rect x="30" y="33" width="4" height="3" fill="var(--pc-pink)" />
        <rect x="31" y="36" width="2" height="2" fill="var(--pc-pink)" />

        {/* Mouth */}
        {openMouth ? (
          <g>
            <rect x="28" y="39" width="8" height="2" fill="var(--pc-mouth-deep)" />
            <rect x="29" y="41" width="6" height="4" fill="var(--pc-mouth-deep)" />
            <rect x="31" y="43" width="3" height="2" fill="var(--pc-pink)" />
            <rect x="28" y="39" width="2" height="3" fill="var(--pc-face-hi)" />
            <rect x="34" y="39" width="2" height="3" fill="var(--pc-face-hi)" />
          </g>
        ) : flatMouth ? (
          <rect
            x={mood === "sleepy" ? 31 : 29}
            y={mood === "sleepy" ? 40 : 41}
            width={mood === "sleepy" ? 4 : 8}
            height={mood === "sleepy" ? 3 : 2}
            fill="var(--pc-mouth-deep)"
          />
        ) : mood === "thinking" ? (
          <g fill="var(--pc-mouth-deep)">
            <rect x="30" y="41" width="6" height="2" />
            <rect x="36" y="39" width="2" height="2" />
          </g>
        ) : (
          <g fill="var(--pc-mouth-deep)">
            <rect x="29" y="39" width="2" height="2" />
            <rect x="31" y="41" width="4" height="2" />
            <rect x="35" y="39" width="2" height="2" />
          </g>
        )}
      </g>

      {/* Mood effects, drawn around the cat */}
      {mood === "hype" && (
        <g fill="var(--pc-lime)">
          <g transform="translate(7 12)">
            <g className="pc-sparkle pc-sparkle--a">
              <rect x="-1" y="-5" width="2" height="4" />
              <rect x="-1" y="1" width="2" height="4" />
              <rect x="-5" y="-1" width="4" height="2" />
              <rect x="1" y="-1" width="4" height="2" />
            </g>
          </g>
          <g transform="translate(57 14)">
            <g className="pc-sparkle pc-sparkle--b">
              <rect x="-1" y="-4" width="2" height="3" />
              <rect x="-1" y="1" width="2" height="3" />
              <rect x="-4" y="-1" width="3" height="2" />
              <rect x="1" y="-1" width="3" height="2" />
            </g>
          </g>
        </g>
      )}

      {(mood === "blush" || mood === "celebrate") && (
        <g>
          <g transform="translate(5 9)">
            <g className="pc-heart pc-heart--a" fill="var(--pc-pink)">
              <rect x="0" y="0" width="3" height="2" />
              <rect x="5" y="0" width="3" height="2" />
              <rect x="0" y="2" width="8" height="2" />
              <rect x="1" y="4" width="6" height="2" />
              <rect x="2" y="6" width="4" height="2" />
              <rect x="3" y="8" width="2" height="1" />
            </g>
          </g>
          <g transform="translate(52 7)">
            <g className="pc-heart pc-heart--b" fill="var(--pc-lime)">
              <rect x="0" y="0" width="3" height="2" />
              <rect x="5" y="0" width="3" height="2" />
              <rect x="0" y="2" width="8" height="2" />
              <rect x="1" y="4" width="6" height="2" />
              <rect x="2" y="6" width="4" height="2" />
              <rect x="3" y="8" width="2" height="1" />
            </g>
          </g>
          {mood === "celebrate" && (
            <g className="pc-confetti">
              <rect x="2" y="24" width="3" height="3" fill="var(--pc-lime)" />
              <rect x="60" y="22" width="3" height="3" fill="var(--pc-pink)" />
              <rect x="8" y="44" width="3" height="3" fill="var(--pc-gold)" />
              <rect x="56" y="46" width="3" height="3" fill="var(--pc-lime)" />
              <rect x="3" y="52" width="2" height="2" fill="var(--pc-pink)" />
            </g>
          )}
        </g>
      )}

      {mood === "sleepy" && (
        <g className="pc-zzz" fill="var(--pc-lime)">
          <g transform="translate(49 12)">
            <rect x="0" y="0" width="8" height="2" />
            <rect x="4" y="2" width="2" height="2" />
            <rect x="2" y="4" width="2" height="2" />
            <rect x="0" y="6" width="8" height="2" />
          </g>
          <g transform="translate(57 3)">
            <rect x="0" y="0" width="5" height="1.5" />
            <rect x="2.5" y="1.5" width="1.5" height="1.5" />
            <rect x="0" y="3" width="5" height="1.5" />
          </g>
        </g>
      )}

      {mood === "awkward" && (
        <g>
          <g transform="translate(49 13)">
            <g className="pc-sweat" fill="var(--pc-sweat)">
              <rect x="0" y="0" width="2" height="2" />
              <rect x="-1" y="2" width="4" height="3" />
              <rect x="-1" y="5" width="4" height="2" fill="var(--pc-shine)" />
            </g>
          </g>
          <g className="pc-sign">
            <rect x="40" y="37" width="22" height="15" fill="var(--pc-lime)" />
            <rect x="42" y="39" width="18" height="11" fill="var(--pc-sign-bg)" />
            <g fill="var(--pc-lime)">
              <rect x="48" y="41" width="6" height="2" />
              <rect x="54" y="43" width="2" height="3" />
              <rect x="50" y="45" width="4" height="2" />
              <rect x="50" y="48" width="2" height="2" />
            </g>
          </g>
        </g>
      )}
    </svg>
  );
}

export default RizzPixelCat;
