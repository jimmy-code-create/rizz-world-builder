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
  | "sleepy"
  | "wink"
  | "shocked"
  | "proud";

/**
 * Lil Rizz, the RIZZ DATE mascot.
 *
 * Drawn by hand as layered SVG shapes: a charcoal night cat with a cream
 * chest, warm amber eyes and fireflies, in a soft Ghibli-inspired storybook
 * style. No images load, each mood changes the face and posture, and motion
 * respects reduced-motion settings.
 */
export function RizzPixelCat({
  mood = "idle",
  size = 96,
  className,
  label,
  dance = false,
}: {
  mood?: PixelCatMood;
  size?: number;
  className?: string;
  /** Un-hides the cat for screen readers. Decorative by default. */
  label?: string;
  /** Bouncy dance loop, used on the Date intro screen. */
  dance?: boolean;
}) {
  const hidden = !label;
  const openMouth = mood === "hype" || mood === "celebrate";
  const happyEyes = mood === "blush" || mood === "celebrate" || mood === "proud";
  const sleepy = mood === "sleepy";
  const proud = mood === "proud";
  const wink = mood === "wink";
  const shocked = mood === "shocked";
  const curious = mood === "curious";
  const thinking = mood === "thinking";
  const awkward = mood === "awkward";
  const gaze = thinking
    ? "translate(1.6 -2.2)"
    : curious || shocked
      ? "translate(0.8 -0.6)"
      : proud
        ? "translate(0 -1)"
        : awkward
          ? "translate(-2 0.8)"
          : undefined;

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={cn("rizz-cat", className)}
      data-mood={mood}
      data-dance={dance || undefined}
      role={hidden ? undefined : "img"}
      aria-label={hidden ? undefined : label}
      aria-hidden={hidden || undefined}
      focusable="false"
    >
      <g className="gc-float">
        {/* Fireflies drifting in the dark */}
        <g className="gc-motes" aria-hidden="true">
          <circle className="gc-mote gc-mote--a" cx="16" cy="38" r="1.6" />
          <circle className="gc-mote gc-mote--b" cx="104" cy="30" r="1.3" />
          <circle className="gc-mote gc-mote--c" cx="98" cy="74" r="1.1" />
        </g>

        {/* Night grass at the cat's feet */}
        <g className="gc-grass" aria-hidden="true">
          <path d="M27 108 C 28 101 26 97 23 94 C 29 96 31 101 31 107 Z" />
          <path d="M32 108 C 34 102 37 99 40 98 C 36 102 35 105 35 108 Z" />
          <path d="M90 108 C 89 101 91 97 94 94 C 88 96 86 101 86 107 Z" />
          <path d="M85 108 C 83 102 80 99 77 98 C 81 102 82 105 82 108 Z" />
        </g>

        <ellipse className="gc-shadow" cx="60" cy="107" rx="33" ry="4.5" />

        {/* Tail curls behind the body */}
        <g className="gc-tail">
          <path
            d="M82 91 C 97 95 108 84 103 72 C 99 63 87 65 88 75 C 88.5 81 94 82 96 78"
            fill="none"
            stroke="#171a20"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M82 91 C 97 95 108 84 103 72 C 99 63 87 65 88 75 C 88.5 81 94 82 96 78"
            fill="none"
            stroke="#2b303b"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M101 69 C 100 66 97 64 94 65"
            fill="none"
            stroke="#6a604f"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>

        {/* Body */}
        <path
          d="M60 57 C 44 58 35 73 36 89 C 37 101 47 106 60 106 C 73 106 83 101 84 89 C 85 73 76 58 60 57 Z"
          fill="#171a20"
          stroke="#2b303b"
          strokeWidth="1.2"
        />
        <path
          d="M39 86 C 39 74 46 63 56 60"
          fill="none"
          stroke="#4d463a"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.75"
        />

        {/* Cream chest fur */}
        <path
          className="gc-chest"
          d="M60 66 C 53 66 49 73 50 82 C 51 91 55 97 60 97 C 65 97 69 91 70 82 C 71 73 67 66 60 66 Z"
        />
        <path
          d="M55 69 C 52 74 52 82 54 88"
          fill="none"
          stroke="#8c8473"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.7"
        />
        <path
          d="M65 69 C 68 74 68 82 66 88"
          fill="none"
          stroke="#8c8473"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Collar and brass bell */}
        <path
          d="M45 70 C 52 75 68 75 75 70"
          fill="none"
          stroke="#2d2b23"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M46 69 C 53 74 67 74 74 69"
          fill="none"
          stroke="#4a4637"
          strokeWidth="0.8"
          strokeLinecap="round"
          opacity="0.8"
        />
        <g className="gc-bell">
          <circle cx="60" cy="77" r="3.4" fill="#c39a48" stroke="#6b5223" strokeWidth="1" />
          <path d="M58.4 77 L61.6 77" stroke="#5a441d" strokeWidth="0.8" />
          <circle cx="61.2" cy="79" r="0.7" fill="#5a441d" />
          <circle cx="59" cy="75.8" r="0.8" fill="#f3db9c" opacity="0.85" />
        </g>

        {/* Hind paws */}
        <path
          d="M39 100 C 42 96 50 97 51 103 C 51.5 106 48 107.5 44 107.5 C 40 107.5 37.5 104.5 39 100 Z"
          fill="#16191f"
          stroke="#2a2f39"
          strokeWidth="1"
        />
        <path
          d="M81 100 C 78 96 70 97 69 103 C 68.5 106 72 107.5 76 107.5 C 80 107.5 82.5 104.5 81 100 Z"
          fill="#16191f"
          stroke="#2a2f39"
          strokeWidth="1"
        />

        {/* Front paws */}
        <g>
          <path
            d="M45 96 C 45 92 52 91.5 54.5 96 C 56.5 100 55 106 49.5 106 C 46 106 44.5 101 45 96 Z"
            fill="#1b1e25"
            stroke="#2b303b"
            strokeWidth="1"
          />
          <path
            d="M75 96 C 75 92 68 91.5 65.5 96 C 63.5 100 65 106 70.5 106 C 74 106 75.5 101 75 96 Z"
            fill="#1b1e25"
            stroke="#2b303b"
            strokeWidth="1"
          />
          <path
            d="M48.5 102.5 L48.5 105.5 M51.5 102.5 L51.5 105.5 M71.5 102.5 L71.5 105.5 M68.5 102.5 L68.5 105.5"
            stroke="#3a404d"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>

        {/* Head, ears and face */}
        <g className="gc-head">
          <g className="gc-ear gc-ear--left">
            <path
              d="M35 34 C 33 23 37 12 43 8 C 48 13 53 20 55 27 Z"
              fill="#171a20"
              stroke="#2b303b"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M38 29 C 38 22 40 16 43 12 C 46 16 49 21 51 26 Z" fill="#9f6b72" />
            <path
              d="M40 21 C 41 17 42 15 43 13"
              stroke="#c18b91"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.8"
            />
            <path
              d="M42 8 C 41 6 40 5 39 4 M44 8 C 44 6 44 4 45 3"
              stroke="#353b47"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>
          <g className="gc-ear gc-ear--right">
            <path
              d="M85 34 C 87 23 83 12 77 8 C 72 13 67 20 65 27 Z"
              fill="#171a20"
              stroke="#2b303b"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M82 29 C 82 22 80 16 77 12 C 74 16 71 21 69 26 Z" fill="#9f6b72" />
            <path
              d="M80 21 C 79 17 78 15 77 13"
              stroke="#c18b91"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.8"
            />
            <path
              d="M78 8 C 79 6 80 5 81 4 M76 8 C 76 6 76 4 75 3"
              stroke="#353b47"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>

          {/* Cheek tufts + rounded head */}
          <path
            d="M39 52 L30 56 L38 59 L33 64 L43 67 Z"
            fill="#171a20"
            stroke="#2b303b"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M81 52 L90 56 L82 59 L87 64 L77 67 Z"
            fill="#171a20"
            stroke="#2b303b"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M60 24 C 43 24 32 35 32 50 C 32 64 44 73 60 73 C 76 73 88 64 88 50 C 88 35 77 24 60 24 Z"
            fill="#171a20"
            stroke="#2b303b"
            strokeWidth="1.2"
          />
          <path
            d="M54 25 C 54 21 57 18 59 16 C 60 19 61 20 62 21 C 64 19 66 18 68 17 C 67 21 65 23 64 25"
            fill="#171a20"
            stroke="#2b303b"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M55 28 C 56 31 57 33 58 35 M60 26 L60 34 M65 28 C 64 31 63 33 62 35"
            stroke="#2b303b"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M37 43 C 39 33 47 27 56 25"
            fill="none"
            stroke="#554c3d"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.8"
          />
          <path
            d="M33 50 C 33 55 35 59 38 63"
            fill="none"
            stroke="#6b5d47"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M39 60 L34 62 M81 60 L86 62"
            stroke="#2b303b"
            strokeWidth="1"
            strokeLinecap="round"
          />

          {(mood === "blush" ||
            mood === "hype" ||
            mood === "celebrate" ||
            mood === "wink" ||
            mood === "listening") && (
            <g className="gc-blush" fill="#b56f78">
              <ellipse cx="42" cy="59.5" rx="5.2" ry="2.8" opacity="0.55" />
              <ellipse cx="78" cy="59.5" rx="5.2" ry="2.8" opacity="0.55" />
            </g>
          )}

          {happyEyes ? (
            <g
              className="gc-eyes gc-eyes--happy"
              fill="none"
              stroke="#e0a541"
              strokeWidth="2.4"
              strokeLinecap="round"
            >
              <path d="M40.5 50 C 43.5 45.8 50 45.8 53 50" />
              <path d="M67 50 C 70 45.8 76.5 45.8 79.5 50" />
            </g>
          ) : wink ? (
            <g className="gc-eyes gc-eyes--wink">
              <g className="gc-look">
                <ellipse cx="47" cy="49" rx="8.8" ry="9.2" fill="#0a0b0e" stroke="#343a46" strokeWidth="1.1" />
                <ellipse cx="47" cy="49.4" rx="7" ry="7.4" fill="#d79730" />
                <ellipse cx="47" cy="50" rx="4.9" ry="5.4" fill="#f0bb52" />
                <ellipse cx="47" cy="49.6" rx="2.4" ry="5.2" fill="#101116" />
                <circle cx="44.6" cy="45.8" r="1.9" fill="#fff8e6" />
                <path d="M67 50 C 70 45.8 76.5 45.8 79.5 50" fill="none" stroke="#e0a541" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
          ) : shocked ? (
            <g className="gc-eyes gc-eyes--shocked">
              {[47, 73].map((cx) => (
                <g key={cx}>
                  <circle cx={cx} cy="49" r="10.2" fill="#fff8e6" />
                  <ellipse cx={cx} cy="49.4" rx="5.4" ry="5.8" fill="#d79730" />
                  <ellipse cx={cx} cy="49.6" rx="2.2" ry="4.4" fill="#101116" />
                  <circle cx={cx - 1.8} cy="46.6" r="1.5" fill="#fff8e6" />
                </g>
              ))}
            </g>
          ) : sleepy ? (
            <g
              className="gc-eyes gc-eyes--sleepy"
              fill="none"
              stroke="#b88436"
              strokeWidth="2.2"
              strokeLinecap="round"
            >
              <path d="M40.5 49 C 43.5 52.5 50 52.5 53 49" />
              <path d="M67 49 C 70 52.5 76.5 52.5 79.5 49" />
            </g>
          ) : (
            <g className="gc-eyes gc-blink">
              <g className="gc-look" transform={gaze}>
                {[47, 73].map((cx) => (
                  <g key={cx}>
                    <ellipse
                      cx={cx}
                      cy="49"
                      rx="8.8"
                      ry="9.2"
                      fill="#0a0b0e"
                      stroke="#343a46"
                      strokeWidth="1.1"
                    />
                    <ellipse cx={cx} cy="49.4" rx="7" ry="7.4" fill="#d79730" />
                    <ellipse cx={cx} cy="50" rx="4.9" ry="5.4" fill="#f0bb52" />
                    <ellipse cx={cx} cy="49.6" rx="2.4" ry="5.2" fill="#101116" />
                    <circle cx={cx - 2.4} cy="45.8" r="1.9" fill="#fff8e6" />
                    <circle cx={cx + 2.3} cy="52.4" r="0.9" fill="#fff8e6" opacity="0.75" />
                    <path
                      d={`M${cx - 8.6} 46.2 C ${cx - 5.5} 40.6 ${cx + 5.5} 40.6 ${cx + 8.6} 46.2`}
                      fill="none"
                      stroke="#343a46"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
              </g>
            </g>
          )}

          {thinking && (
            <path
              d="M40 39.5 C 43 38 48 38 51 39.5 M69 37.5 C 72 36 77 36.5 80 38.5"
              fill="none"
              stroke="#4b5260"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          )}
          {awkward && (
            <path
              d="M40 39 C 43 39.5 48 40 51 40.5 M69 40.5 C 72 39.5 77 39 80 39.5"
              fill="none"
              stroke="#4b5260"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          )}

          {/* Nose */}
          <path
            d="M57.5 55.2 Q60 53.7 62.5 55.2 Q61.5 57.7 60 58.2 Q58.5 57.7 57.5 55.2 Z"
            fill="#c98a90"
          />
          <path
            d="M59.2 54.6 Q60 54.2 60.8 54.6"
            stroke="#e3aab0"
            strokeWidth="0.7"
            strokeLinecap="round"
            fill="none"
          />

          {/* Mouth */}
          {openMouth ? (
            <g className="gc-mouth">
              <path
                d="M53 59.5 Q60 60.5 67 59.5 Q64.5 67 60 67 Q55.5 67 53 59.5 Z"
                fill="#2a181c"
                stroke="#4a2a30"
                strokeWidth="0.8"
              />
              <path
                d="M56.5 64.3 Q60 62.6 63.5 64.3 Q62.2 66.4 60 66.4 Q57.8 66.4 56.5 64.3 Z"
                fill="#b56f78"
              />
              <path
                d="M54.8 60.4 Q60 61.4 65.2 60.4"
                fill="none"
                stroke="#f1e5cb"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
          ) : awkward ? (
            <path
              d="M55.5 61.8 Q60 60.6 64.5 61.8"
              fill="none"
              stroke="#3a404d"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ) : shocked ? (
            <ellipse cx="60" cy="62" rx="3" ry="4" fill="#2a181c" stroke="#4a2a30" strokeWidth="0.7" />
          ) : proud || wink ? (
            <path d="M54.5 59.5 Q60 63.5 65.5 59.5" fill="none" stroke="#3a404d" strokeWidth="1.5" strokeLinecap="round" />
          ) : curious || thinking ? (
            <ellipse
              cx="60"
              cy="61.5"
              rx="2.1"
              ry="2.5"
              fill="#2a181c"
              stroke="#4a2a30"
              strokeWidth="0.7"
            />
          ) : (
            <path
              d="M60 58.2 C 59 61.2 56.2 62 54.4 60.2 M60 58.2 C 61 61.2 63.8 62 65.6 60.2"
              fill="none"
              stroke="#3a404d"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          )}

          {/* Whiskers */}
          <g
            fill="none"
            stroke="#6a6f7d"
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity="0.82"
          >
            <path d="M36 55.8 Q24 52.6 16 53.6" />
            <path d="M35 59.6 Q24 59.4 15 61.6" />
            <path d="M36.5 63 Q26 65.6 20 68.8" />
            <path d="M84 55.8 Q96 52.6 104 53.6" />
            <path d="M85 59.6 Q96 59.4 105 61.6" />
            <path d="M83.5 63 Q94 65.6 100 68.8" />
          </g>
        </g>

        {/* Mood accents */}
        {awkward && (
          <g className="gc-sweat">
            <path
              d="M94 34 C 97.5 39 99.5 42 97.3 45 C 95.2 47.4 91.4 46.4 91.2 43.2 C 91 40.6 92.6 38 94 34 Z"
              fill="#8eafc2"
              stroke="#b7d2e0"
              strokeWidth="0.8"
            />
            <circle cx="93.4" cy="42.6" r="0.9" fill="#d7e9f2" />
          </g>
        )}
        {thinking && (
          <g className="gc-thought" fill="#b8ae97">
            <circle cx="90" cy="26" r="2" opacity="0.9" />
            <circle cx="96" cy="20" r="2.7" opacity="0.72" />
            <circle cx="103" cy="13" r="3.4" opacity="0.52" />
          </g>
        )}
        {sleepy && (
          <g
            className="gc-zzz"
            fill="none"
            stroke="#b8ae97"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path className="gc-z gc-z--a" d="M92 28 L100 28 L92 37 L100 37" />
            <path className="gc-z gc-z--b" d="M103 17 L109 17 L103 24 L109 24" />
          </g>
        )}
        {(mood === "hype" || mood === "celebrate" || mood === "blush" || mood === "proud") && (
          <g className="gc-sparks" fill="#e8c36a">
            <path
              className="gc-spark gc-spark--a"
              d="M18 24 L20 29 L25 31 L20 33 L18 38 L16 33 L11 31 L16 29 Z"
            />
            <path
              className="gc-spark gc-spark--b"
              d="M101 58 L102.5 61.5 L106 63 L102.5 64.5 L101 68 L99.5 64.5 L96 63 L99.5 61.5 Z"
            />
          </g>
        )}
        {mood === "listening" && (
          <g
            className="gc-hear"
            fill="none"
            stroke="#c7bba1"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.8"
          >
            <path d="M92 34 C 96 37 96 43 92 46" />
            <path d="M97 30 C 103 35 103 45 97 50" opacity="0.55" />
          </g>
        )}
      </g>
    </svg>
  );
}

export default RizzPixelCat;
