import { cn } from "@/lib/utils";
import "./effects.css";

/**
 * Profile-page scenes: code-only SVG layered over the banner. Two variants
 * ship with the new set, replacing every retired web/petal scene:
 *
 *   crt-room  — retro monitors with scanlines, a soft green glow and static
 *               dots, drawn in banner coordinates (320×240). Inspired by the
 *               CRT-lab reference the owner saved on Pinterest.
 *   aurora    — soft lime-cyan aurora ribbons drifting over the banner with
 *               rising motes. The calm, premium night-sky scene.
 *
 * Both draw on transparency — no plate, no bitmap — so the banner photo stays
 * visible underneath. Motion is transform/opacity only and stops for
 * reduced motion (see effects.css).
 */
export type ProfileFxVariant = "crt-room" | "aurora";

const PAPER = "#f4f1e7";
const LIME = "#c9ff3d";
const INK = "#0a0a0b";

function CrtRoom({ animated }: { animated: boolean }) {
  const screens = [
    { x: 18, y: 26, w: 78, h: 56 },
    { x: 112, y: 14, w: 96, h: 68 },
    { x: 224, y: 30, w: 78, h: 56 },
  ];
  const dots = [
    { x: 40, y: 8, r: 1.5, d: 0 },
    { x: 96, y: 16, r: 1.2, d: 1.4 },
    { x: 160, y: 6, r: 1.6, d: 2.6 },
    { x: 208, y: 18, r: 1.1, d: 0.8 },
    { x: 262, y: 8, r: 1.4, d: 3.4 },
    { x: 300, y: 20, r: 1.2, d: 2 },
  ];
  return (
    <svg
      viewBox="0 0 320 240"
      preserveAspectRatio="xMidYMin slice"
      className="fx2-profile pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="fx2-room-glow" cx="0.5" cy="0.35" r="0.75">
          <stop offset="0%" stopColor="#39d353" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#39d353" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#39d353" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fx2-screen-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#123522" />
          <stop offset="100%" stopColor="#0a1f14" />
        </linearGradient>
        <pattern id="fx2-scanlines" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="4" height="1.6" fill="#39d353" opacity="0.18" />
        </pattern>
      </defs>

      <rect x="0" y="0" width="320" height="240" fill="url(#fx2-room-glow)" />

      {/* Monitors: body, screen, scanlines, text lines, stand. */}
      {screens.map((s, si) => (
        <g key={si}>
          <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="6" fill="#1a1a1c" fillOpacity="0.82" stroke="#39d353" strokeOpacity="0.5" strokeWidth="1.4" />
          <rect x={s.x + 6} y={s.y + 6} width={s.w - 12} height={s.h - 20} rx="3" fill="url(#fx2-screen-grad)" />
          <rect x={s.x + 6} y={s.y + 6} width={s.w - 12} height={s.h - 20} rx="3" fill="url(#fx2-scanlines)" />
          {/* Header bar + text lines. */}
          <rect x={s.x + 10} y={s.y + 10} width={s.w - 20} height="5" rx="2" fill="#39d353" opacity="0.85" />
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={s.x + 10}
              y={s.y + 21 + i * 8}
              width={(s.w - 20) * (i === 2 ? 0.55 : 0.85)}
              height="3.4"
              rx="1.7"
              fill="#7CFC9A"
              opacity={0.75 - i * 0.15}
              className={animated ? "fx2-screen-flicker" : undefined}
              style={animated ? { animationDelay: `${si * 0.7 + i * 0.3}s` } : undefined}
            />
          ))}
          {/* Neck + base. */}
          <rect x={s.x + s.w / 2 - 4} y={s.y + s.h} width="8" height="7" fill="#1a1a1c" fillOpacity="0.82" />
          <rect x={s.x + s.w / 2 - 16} y={s.y + s.h + 7} width="32" height="4" rx="2" fill="#1a1a1c" fillOpacity="0.82" />
          {/* Power dot. */}
          <circle cx={s.x + s.w - 10} cy={s.y + s.h - 4} r="1.8" fill={LIME} className={animated ? "fx2-glow-dot" : undefined} />
        </g>
      ))}

      {/* Static dots drifting down. */}
      {dots.map((d) => (
        <circle
          key={`${d.x}-${d.y}`}
          cx={d.x}
          cy={d.y}
          r={d.r}
          fill="#d9ffe2"
          opacity="0.7"
          className={animated ? "fx2-mote-drift" : undefined}
          style={animated ? { animationDelay: `${d.d}s` } : undefined}
        />
      ))}

      {/* Warm lamp glow blobs in the corners (the reference room's lamps). */}
      <circle cx="14" cy="10" r="26" fill="#ffb454" opacity="0.14" className={animated ? "fx2-lamp-glow" : undefined} />
      <circle cx="306" cy="8" r="22" fill="#ffb454" opacity="0.12" className={animated ? "fx2-lamp-glow" : undefined} style={animated ? { animationDelay: "1.6s" } : undefined} />

      {/* Play glitch badge top-center. */}
      <g transform="translate(160 96)">
        <g className={animated ? "fx2-glitch-jitter" : undefined}>
          <path d="M-9 -13 L13 0 L-9 13 Z" fill="#7CFC9A" fillOpacity="0.9" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M-9 -13 L13 0 L-9 13 Z" transform="translate(4 0)" fill="none" stroke="#ff2d55" strokeWidth="1.6" opacity="0.65" />
        </g>
      </g>
    </svg>
  );
}

function Aurora({ animated }: { animated: boolean }) {
  const motes = [
    { x: 52, y: 20, r: 1.6, d: 0 },
    { x: 120, y: 10, r: 1.2, d: 1.8 },
    { x: 190, y: 26, r: 1.5, d: 3.2 },
    { x: 252, y: 14, r: 1.1, d: 0.9 },
    { x: 292, y: 34, r: 1.4, d: 2.4 },
    { x: 88, y: 44, r: 1, d: 4.1 },
  ];
  return (
    <svg
      viewBox="0 0 320 240"
      preserveAspectRatio="xMidYMin slice"
      className="fx2-profile pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="fx2-aurora-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#c9ff3d" />
          <stop offset="50%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#a78bfa" />
        </linearGradient>
        <radialGradient id="fx2-aurora-glow" cx="0.5" cy="0.2" r="0.8">
          <stop offset="0%" stopColor="#c9ff3d" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#c9ff3d" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width="320" height="240" fill="url(#fx2-aurora-glow)" />

      {/* Aurora ribbons: the same wave drawn three times, offsets drifting. */}
      <g className={animated ? "fx2-aurora-drift-a" : undefined}>
        <path
          d="M-20 70 C60 20 120 110 200 60 C260 24 300 80 340 50 L340 0 L-20 0 Z"
          fill="url(#fx2-aurora-grad)"
          opacity="0.32"
        />
      </g>
      <g className={animated ? "fx2-aurora-drift-b" : undefined}>
        <path
          d="M-20 96 C70 48 140 128 220 82 C270 54 310 100 340 78 L340 0 L-20 0 Z"
          fill="url(#fx2-aurora-grad)"
          opacity="0.18"
        />
      </g>
      <g className={animated ? "fx2-aurora-drift-c" : undefined}>
        <path
          d="M-20 50 C80 6 150 88 230 40 C280 10 315 55 340 30 L340 0 L-20 0 Z"
          fill="#ffffff"
          opacity="0.1"
        />
      </g>

      {/* Stars with twinkle. */}
      {motes.map((m) => (
        <circle
          key={`${m.x}-${m.y}`}
          cx={m.x}
          cy={m.y}
          r={m.r}
          fill="#ffffff"
          opacity="0.85"
          className={animated ? "fx2-twinkle-plain" : undefined}
          style={animated ? { animationDelay: `${m.d}s` } : undefined}
        />
      ))}

      {/* Rising motes over the identity row area. */}
      {[70, 150, 235].map((x, i) => (
        <circle
          key={x}
          cx={x}
          cy={110}
          r="1.8"
          fill={LIME}
          opacity="0.55"
          className={animated ? "fx2-mote-rise" : undefined}
          style={animated ? { animationDelay: `${i * 1.4}s` } : undefined}
        />
      ))}

      {/* Moon crescent top-right corner. */}
      <g transform="translate(296 26) rotate(24)">
        <path d="M6 -10 A10.5 10.5 0 1 0 6 10 A8.4 8.4 0 1 1 6 -10 Z" fill="#ffffff" opacity="0.9" />
      </g>

      {/* Paper-white base line so the scene reads on a bright banner. */}
      <path d="M0 118 C80 100 180 124 320 104" fill="none" stroke={PAPER} strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function ProfileEffectSvg({
  variant,
  animated = true,
  once = false,
  className,
}: {
  variant: ProfileFxVariant;
  animated?: boolean;
  /** Play the entrance a single time per open instead of looping forever. */
  once?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("pointer-events-none absolute inset-0 block", once && "fx2-once", className)}>
      {variant === "crt-room" ? <CrtRoom animated={animated} /> : <Aurora animated={animated} />}
    </span>
  );
}
