import { cn } from "@/lib/utils";
import "./effects.css";

/**
 * Chubby avatar decorations.
 *
 * Each variant is a hand-drawn SVG ring that lives OUTSIDE the avatar circle —
 * paper-cream shapes with an ink outline, a blush and a lime sparkle. There is
 * no background plate and no bitmap frame, so the decoration sits directly on
 * the banner and the photo shows through the middle untouched. The wrapper is
 * 20% larger than the avatar box, which is exactly the space the art needs
 * (viewBox 140 ≈ avatar diameter 100 + overhang on both sides).
 */
const INK = "#0a0a0b";
const PAPER = "#f4f1e7";
const SIGNAL = "#c9ff3d";
const BLUSH = "#ffb4a8";

const CENTER = 70;
const RING = 55.5;

export type ChubbyVariant =
  "cloud" | "paws" | "bloom" | "orbit" | "pixelhearts" | "ember" | "astro";

function polar(angleDeg: number, radius: number) {
  const angle = (angleDeg * Math.PI) / 180;
  return { x: CENTER + Math.cos(angle) * radius, y: CENTER + Math.sin(angle) * radius };
}

/**
 * A scalloped ring: 24 tangent bumps joined by one continuous outline, so the
 * cloud reads as a single puffy sticker instead of a chain of overlapping
 * circles. Bump radius is the tangent radius for the ring, which makes adjacent
 * arcs meet exactly.
 */
const BUMPS = 24;
const BUMP_BASE = RING + 1.5;
const BUMP_RADIUS = BUMP_BASE * Math.sin(Math.PI / BUMPS);

function scallopedRing() {
  const step = (Math.PI * 2) / BUMPS;
  const tangentRadius = BUMP_BASE * Math.cos(step / 2);
  const point = (angle: number) => [
    CENTER + Math.cos(angle) * tangentRadius,
    CENTER + Math.sin(angle) * tangentRadius,
  ];
  const first = point(-step / 2);
  let d = `M${first[0].toFixed(2)} ${first[1].toFixed(2)}`;
  for (let i = 0; i < BUMPS; i += 1) {
    const next = point(i * step + step / 2);
    d += ` A${BUMP_RADIUS.toFixed(2)} ${BUMP_RADIUS.toFixed(2)} 0 0 1 ${next[0].toFixed(2)} ${next[1].toFixed(2)}`;
  }
  return `${d} Z`;
}

const CLOUD_PATH = scallopedRing();

function Cloud({ animated }: { animated: boolean }) {
  return (
    <>
      <path d={CLOUD_PATH} fill={PAPER} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />

      {/* Blush on the cheeks of the ring, plus a small sleeping-soft highlight. */}
      {[
        { angle: -148, rx: 5.4, ry: 3.2 },
        { angle: -32, rx: 5.4, ry: 3.2 },
      ].map((cheek) => {
        const point = polar(cheek.angle, BUMP_BASE - 2.5);
        return (
          <ellipse
            key={cheek.angle}
            cx={point.x}
            cy={point.y}
            rx={cheek.rx}
            ry={cheek.ry}
            fill={BLUSH}
            opacity="0.8"
          />
        );
      })}
      {[196, 262, 300].map((deg) => {
        const point = polar(deg, BUMP_BASE - 1.5);
        return (
          <circle key={`dot-${deg}`} cx={point.x} cy={point.y} r="1.2" fill={INK} opacity="0.28" />
        );
      })}

      {[22, 158, 250, 322].map((deg, i) => {
        const point = polar(deg, 66.5);
        return (
          <g key={`sparkle-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-chubby-sparkle" : undefined}
              style={animated ? { animationDelay: `${0.4 + i * 0.5}s` } : undefined}
            >
              <path
                d="M0 -6.6 L1.9 -1.9 L6.6 0 L1.9 1.9 L0 6.6 L-1.9 1.9 L-6.6 0 L-1.9 -1.9 Z"
                fill={SIGNAL}
                stroke={INK}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })}
    </>
  );
}

function Paws({ animated }: { animated: boolean }) {
  return (
    <>
      {Array.from({ length: 6 }, (_, i) => i * 60).map((deg, i) => (
        <g key={deg} transform={`rotate(${deg} ${CENTER} ${CENTER})`}>
          <g
            className={animated ? "fx-chubby-paw" : undefined}
            style={animated ? { animationDelay: `${i * 0.24}s` } : undefined}
          >
            <ellipse
              cx={CENTER}
              cy={CENTER - RING + 4.5}
              rx="7.4"
              ry="6.3"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2.4"
            />
            <circle
              cx={CENTER - 6.2}
              cy={CENTER - RING - 2.4}
              r="3"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2.2"
            />
            <circle
              cx={CENTER}
              cy={CENTER - RING - 4.6}
              r="3.2"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2.2"
            />
            <circle
              cx={CENTER + 6.2}
              cy={CENTER - RING - 2.4}
              r="3"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2.2"
            />
            <ellipse
              cx={CENTER}
              cy={CENTER - RING + 5.4}
              rx="2.6"
              ry="1.7"
              fill={BLUSH}
              opacity="0.85"
            />
          </g>
        </g>
      ))}
    </>
  );
}

const HEART =
  "M0 6.5 C-4.4 3.5 -7 0.9 -7 -1.9 C-7 -4.7 -5 -6.5 -2.6 -6.5 C-1.2 -6.5 -0.3 -5.6 0 -4.9 " +
  "C0.3 -5.6 1.2 -6.5 2.6 -6.5 C5 -6.5 7 -4.7 7 -1.9 C7 0.9 4.4 3.5 0 6.5 Z";

function Bloom({ animated }: { animated: boolean }) {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => i * 45).map((deg, i) => (
        <g
          key={deg}
          transform={`rotate(${deg} ${CENTER} ${CENTER}) translate(${CENTER} ${CENTER - RING})`}
        >
          <g
            className={animated ? "fx-chubby-heart" : undefined}
            style={animated ? { animationDelay: `${i * 0.22}s` } : undefined}
          >
            <path
              d={HEART}
              transform={i % 2 === 0 ? undefined : "scale(0.82)"}
              fill={PAPER}
              stroke={INK}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
          </g>
        </g>
      ))}

      {Array.from({ length: 8 }, (_, i) => i * 45 + 22.5).map((deg) => {
        const point = polar(deg, 62);
        return (
          <g key={`leaf-${deg}`} transform={`translate(${point.x} ${point.y}) rotate(${deg + 90})`}>
            <ellipse rx="3.4" ry="1.8" fill={SIGNAL} stroke={INK} strokeWidth="1.4" />
          </g>
        );
      })}
    </>
  );
}

function Orbit({ animated }: { animated: boolean }) {
  return (
    <>
      {/* Tilted dashed orbit the avatar sits inside, Discord-style. */}
      <g transform={`rotate(-18 ${CENTER} ${CENTER})`}>
        <ellipse
          cx={CENTER}
          cy={CENTER}
          rx={66}
          ry={24}
          fill="none"
          stroke={PAPER}
          strokeWidth="2.2"
          strokeDasharray="1 7"
          strokeLinecap="round"
          opacity="0.9"
        />
      </g>
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING + 8}
        fill="none"
        stroke={SIGNAL}
        strokeWidth="2"
        strokeDasharray="0.5 9"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Two planets ride the orbit: the whole group rotates, they lead. */}
      <g className={animated ? "fx-orbit-spin" : undefined}>
        {[0, 210].map((deg, i) => {
          const point = polar(deg, RING + 8);
          return (
            <g key={deg} transform={`translate(${point.x} ${point.y})`}>
              <circle
                r={i === 0 ? 5 : 3.6}
                fill={i === 0 ? PAPER : SIGNAL}
                stroke={INK}
                strokeWidth="2"
              />
              {i === 0 && (
                <ellipse
                  rx="9"
                  ry="3"
                  fill="none"
                  stroke={SIGNAL}
                  strokeWidth="1.8"
                  transform="rotate(-18)"
                />
              )}
            </g>
          );
        })}
      </g>
      {[70, 160, 300].map((deg, i) => {
        const point = polar(deg, 66);
        return (
          <g key={`star-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-chubby-sparkle" : undefined}
              style={animated ? { animationDelay: `${i * 0.7}s` } : undefined}
            >
              <path
                d="M0 -5 L1.5 -1.5 L5 0 L1.5 1.5 L0 5 L-1.5 1.5 L-5 0 L-1.5 -1.5 Z"
                fill={PAPER}
                stroke={INK}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })}
    </>
  );
}

const PIXEL_HEART_ROWS = ["XX.XX", "XXXXX", "XXXXX", ".XXX.", "..X.."];

function PixelHeart({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  // One stroked path for the whole pixel block: chunky cells, no plate.
  const d = PIXEL_HEART_ROWS.flatMap((row, ry) =>
    [...row].flatMap((cell, rx) => {
      if (cell !== "X") return [];
      const px = rx * 3 - 7.5;
      const py = ry * 3 - 7.5;
      return [`M${px} ${py}h2.8v2.8h-2.8Z`];
    }),
  ).join(" ");
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={d} fill="#ff5c7a" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
    </g>
  );
}

function PixelHearts({ animated }: { animated: boolean }) {
  return (
    <>
      {[18, 96, 168, 246, 318].map((deg, i) => {
        const point = polar(deg, RING + 9);
        return (
          <g key={`px-${deg}`}>
            <g
              className={animated ? "fx-heart-rise" : undefined}
              style={animated ? { animationDelay: `${i * 0.45}s` } : undefined}
            >
              <PixelHeart x={point.x} y={point.y} s={i % 2 === 0 ? 1 : 0.78} />
            </g>
          </g>
        );
      })}
      {[58, 210, 282].map((deg, i) => {
        const point = polar(deg, RING - 3);
        return (
          <circle
            key={`dot-${deg}`}
            cx={point.x}
            cy={point.y}
            r="1.8"
            fill={SIGNAL}
            stroke={INK}
            strokeWidth="1.2"
            opacity={0.9 - i * 0.15}
          />
        );
      })}
    </>
  );
}

const FLAME =
  "M0 -11 C4 -5 6.5 -1.5 6.5 2.5 C6.5 7 3.4 10 0 10 C-3.4 10 -6.5 7 -6.5 2.5 C-6.5 -1.5 -3.5 -5 0 -11 Z";

function Ember({ animated }: { animated: boolean }) {
  return (
    <>
      {Array.from({ length: 9 }, (_, i) => i * 40 + 8).map((deg, i) => {
        const point = polar(deg, RING + 4);
        return (
          <g
            key={`flame-${deg}`}
            transform={`translate(${point.x} ${point.y}) rotate(${deg + 90})`}
          >
            <g
              className={animated ? "fx-flame-flicker" : undefined}
              style={animated ? { animationDelay: `${i * 0.18}s` } : undefined}
            >
              <path
                d={FLAME}
                fill="#ff7a3d"
                stroke={INK}
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path d={FLAME} transform="translate(0 2.5) scale(0.55)" fill="#ffd23d" />
            </g>
          </g>
        );
      })}
      {[40, 130, 205, 285, 330].map((deg, i) => {
        const point = polar(deg, RING + 13);
        return (
          <circle
            key={`ember-${deg}`}
            cx={point.x}
            cy={point.y}
            r="1.7"
            fill="#ffb03d"
            opacity={0.95 - i * 0.12}
          />
        );
      })}
    </>
  );
}

function Astro({ animated }: { animated: boolean }) {
  const moon = polar(-52, RING + 7);
  return (
    <>
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING + 5}
        fill="none"
        stroke={PAPER}
        strokeWidth="2"
        strokeDasharray="0.5 8"
        strokeLinecap="round"
        opacity="0.8"
      />
      {/* Crescent moon riding the top-right of the ring. */}
      <g transform={`translate(${moon.x} ${moon.y}) rotate(24)`}>
        <path
          d="M5.5 -8 A8.5 8.5 0 1 0 5.5 8 A6.8 6.8 0 1 1 5.5 -8 Z"
          fill={SIGNAL}
          stroke={INK}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </g>
      {[36, 108, 178, 252, 322].map((deg, i) => {
        const point = polar(deg, RING + 6);
        return (
          <g key={`astro-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-chubby-sparkle" : undefined}
              style={animated ? { animationDelay: `${i * 0.55}s` } : undefined}
            >
              <path
                d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z"
                fill={PAPER}
                stroke={INK}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })}
      {[75, 215, 285].map((deg) => {
        const point = polar(deg, RING - 4);
        return (
          <circle
            key={`adot-${deg}`}
            cx={point.x}
            cy={point.y}
            r="1.7"
            fill={PAPER}
            opacity="0.9"
          />
        );
      })}
    </>
  );
}

export function ChubbyDecoration({
  variant,
  className,
  animated = true,
}: {
  variant: ChubbyVariant;
  className?: string;
  /** Static art (no loops) for reduced-motion members and dense grids. */
  animated?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none absolute -inset-[20%] block", className)}
    >
      <svg
        viewBox="0 0 140 140"
        className={cn("block h-full w-full", animated && "fx-chubby")}
        focusable="false"
        aria-hidden="true"
      >
        {variant === "cloud" && <Cloud animated={animated} />}
        {variant === "paws" && <Paws animated={animated} />}
        {variant === "bloom" && <Bloom animated={animated} />}
        {variant === "orbit" && <Orbit animated={animated} />}
        {variant === "pixelhearts" && <PixelHearts animated={animated} />}
        {variant === "ember" && <Ember animated={animated} />}
        {variant === "astro" && <Astro animated={animated} />}
      </svg>
    </span>
  );
}
