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
  | "cloud"
  | "paws"
  | "bloom"
  | "orbit"
  | "pixelhearts"
  | "ember"
  | "astro"
  | "deepocean"
  | "sakura"
  | "neoncyber"
  | "royalgold"
  | "galaxy";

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
      <defs>
        <linearGradient id="fx-cloud-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffdf4" />
          <stop offset="62%" stopColor={PAPER} />
          <stop offset="100%" stopColor="#f3d3c2" />
        </linearGradient>
      </defs>
      <path
        d={CLOUD_PATH}
        fill="url(#fx-cloud-grad)"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Stitched inner seam, like a plush toy's dashed stitching. */}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING - 8}
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
        strokeDasharray="0.5 5"
        strokeLinecap="round"
        opacity="0.32"
      />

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

      {/* Raindrops dripping off the bottom bumps. */}
      {[58, 90, 122].map((deg, i) => {
        const point = polar(deg, RING + 10);
        return (
          <g
            key={`rain-${deg}`}
            className={animated ? "fx-heart-rise" : undefined}
            style={animated ? { animationDelay: `${i * 0.5}s` } : undefined}
          >
            <path
              d="M0 -4 C2.2 -1.2 3 0.8 3 2.2 C3 4.4 1.6 6 0 6 C-1.6 6 -3 4.4 -3 2.2 C-3 0.8 -2.2 -1.2 0 -4 Z"
              transform={`translate(${point.x} ${point.y})`}
              fill="#7dd3fc"
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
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
            <ellipse
              cx={CENTER}
              cy={CENTER - RING + 4.5}
              rx="3.6"
              ry="2.9"
              fill={BLUSH}
              opacity="0.55"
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

      <MiniPaws />
    </>
  );
}

/** A row of mini paw prints tucked between the six main paws. */
function MiniPaws() {
  return (
    <>
      {[30, 90, 150, 210, 270, 330].map((deg) => {
        const point = polar(deg, RING + 2);
        return (
          <g
            key={`mini-paw-${deg}`}
            transform={`translate(${point.x} ${point.y}) rotate(${deg + 90}) scale(0.52)`}
            opacity="0.85"
          >
            <ellipse cx={0} cy={4.5} rx="7.4" ry="6.3" fill={PAPER} stroke={INK} strokeWidth="3" />
            <circle cx={-6.2} cy={-2.4} r="3" fill={PAPER} stroke={INK} strokeWidth="2.8" />
            <circle cx={0} cy={-4.6} r="3.2" fill={PAPER} stroke={INK} strokeWidth="2.8" />
            <circle cx={6.2} cy={-2.4} r="3" fill={PAPER} stroke={INK} strokeWidth="2.8" />
          </g>
        );
      })}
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
            <path
              d={HEART}
              transform={`translate(-1.7 -2) scale(${i % 2 === 0 ? 0.5 : 0.41})`}
              fill="#ffffff"
              opacity="0.7"
            />
            <circle
              cx={0}
              cy={0.6}
              r="1.7"
              fill={SIGNAL}
              stroke={INK}
              strokeWidth="1.1"
            />
          </g>
        </g>
      ))}

      {Array.from({ length: 8 }, (_, i) => i * 45 + 22.5).map((deg) => {
        const point = polar(deg, 62);
        return (
          <g key={`leaf-${deg}`} transform={`translate(${point.x} ${point.y}) rotate(${deg + 90})`}>
            <ellipse rx="3.4" ry="1.8" fill={SIGNAL} stroke={INK} strokeWidth="1.4" />
            <path d="M-2.8 0 H2.8" stroke={INK} strokeWidth="0.9" opacity="0.5" />
          </g>
        );
      })}
    </>
  );
}

function Orbit({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <radialGradient id="fx-planet-grad" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#bfe3ff" />
          <stop offset="100%" stopColor="#7dd3fc" />
        </radialGradient>
      </defs>
      {/* Tilted dashed orbit the avatar sits inside, Discord-style. */}
      <g transform={`rotate(24 ${CENTER} ${CENTER})`}>
        <ellipse
          cx={CENTER}
          cy={CENTER}
          rx={59}
          ry={19}
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="1.6"
          strokeDasharray="1 6"
          strokeLinecap="round"
          opacity="0.65"
        />
      </g>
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
                fill={i === 0 ? "url(#fx-planet-grad)" : SIGNAL}
                stroke={INK}
                strokeWidth="2"
              />
              {i === 0 && (
                <>
                  <circle cx={-1.6} cy={-1.2} r="1.1" fill={INK} opacity="0.22" />
                  <circle cx={1.8} cy={1.4} r="0.8" fill={INK} opacity="0.18" />
                </>
              )}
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
      {/* Comet trail sweeping past the top-left of the orbit. */}
      {[128, 133, 138].map((deg, i) => {
        const point = polar(deg, RING + 9);
        return (
          <circle
            key={`comet-${deg}`}
            cx={point.x}
            cy={point.y}
            r={2.6 - i * 0.7}
            fill="#ffffff"
            stroke={INK}
            strokeWidth="1.2"
            opacity={0.85 - i * 0.25}
          />
        );
      })}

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
      <path
        d={d}
        transform="translate(1.4 1.4)"
        fill={INK}
        opacity="0.22"
        stroke="none"
      />
      <path d={d} fill="#ff5c7a" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
      <path
        d="M-7.5 -7.5h2.8v2.8h-2.8Z M-4.5 -7.5h2.8v2.8h-2.8Z"
        fill="#ffffff"
        opacity="0.55"
      />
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
      {[128, 252].map((deg, i) => {
        const point = polar(deg, RING + 5);
        return (
          <g
            key={`px-plus-${deg}`}
            transform={`translate(${point.x} ${point.y})`}
            className={animated ? "fx-chubby-sparkle" : undefined}
            style={animated ? { animationDelay: `${0.6 + i * 0.8}s` } : undefined}
          >
            <path
              d="M0 -4.6 L1.3 -1.3 L4.6 0 L1.3 1.3 L0 4.6 L-1.3 1.3 L-4.6 0 L-1.3 -1.3 Z"
              fill={SIGNAL}
              stroke={INK}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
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
      <defs>
        <linearGradient id="fx-flame-grad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ff5a2a" />
          <stop offset="55%" stopColor="#ff8a3d" />
          <stop offset="100%" stopColor="#ffc93d" />
        </linearGradient>
        <radialGradient id="fx-ember-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#ff7a3d" stopOpacity="0" />
          <stop offset="62%" stopColor="#ff7a3d" stopOpacity="0" />
          <stop offset="82%" stopColor="#ff7a3d" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#ff7a3d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r={69} fill="url(#fx-ember-glow)" />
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
                fill="url(#fx-flame-grad)"
                stroke={INK}
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path d={FLAME} transform="translate(0 2.5) scale(0.55)" fill="#ffd23d" />
              <path d={FLAME} transform="translate(0 4.2) scale(0.3)" fill="#fff3c4" />
            </g>
          </g>
        );
      })}
      {[40, 130, 205, 285, 330].map((deg, i) => {
        const point = polar(deg, RING + 13);
        return (
          <g
            key={`ember-${deg}`}
            className={animated ? "fx-float-up" : undefined}
            style={animated ? { animationDelay: `${i * 0.45}s` } : undefined}
          >
            <circle
              cx={point.x}
              cy={point.y}
              r="1.7"
              fill="#ffb03d"
              opacity={0.95 - i * 0.12}
            />
          </g>
        );
      })}
    </>
  );
}

function Astro({ animated }: { animated: boolean }) {
  const moon = polar(-52, RING + 7);
  const comet = polar(196, RING + 8);
  const planet = polar(148, RING + 2);
  return (
    <>
      <defs>
        <linearGradient id="fx-moon-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe98a" />
          <stop offset="100%" stopColor="#f5b301" />
        </linearGradient>
        <linearGradient id="fx-comet-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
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
          fill="url(#fx-moon-grad)"
          stroke={INK}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx={-2.4} cy={-2} r="1.3" fill="#d99a00" opacity="0.55" />
        <circle cx={0.6} cy={3.4} r="0.9" fill="#d99a00" opacity="0.45" />
      </g>
      {/* Comet streaking in from the left, and a tiny ringed planet. */}
      <g transform={`translate(${comet.x} ${comet.y}) rotate(32)`}>
        <g className={animated ? "fx-float-up" : undefined}>
          <path
            d="M0 0 L-17 -4"
            stroke="url(#fx-comet-grad)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle r="2.8" fill="#ffffff" stroke={INK} strokeWidth="1.3" />
        </g>
      </g>
      <g transform={`translate(${planet.x} ${planet.y})`}>
        <circle r="3.4" fill="#7dd3fc" stroke={INK} strokeWidth="1.6" />
        <ellipse
          rx="6.4"
          ry="1.9"
          fill="none"
          stroke={PAPER}
          strokeWidth="1.5"
          transform="rotate(-18)"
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


function arcPath(radius: number, startDeg: number, endDeg: number) {
  const s = polar(startDeg, radius);
  const e = polar(endDeg, radius);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M${s.x.toFixed(2)} ${s.y.toFixed(2)} A${radius} ${radius} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

function starPoints(outer: number, inner: number, points = 5) {
  return Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / points - Math.PI / 2;
    return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
  }).join(" ");
}

function gemPoints(r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
  }).join(" ");
}

const PETAL =
  "M0 -10 C5.5 -4.5 6.5 1.5 3 6.5 C1.6 8.6 -1.6 8.6 -3 6.5 C-6.5 1.5 -5.5 -4.5 0 -10 Z";

function DeepOcean({ animated }: { animated: boolean }) {
  const kelp = (deg: number, flip: boolean) => {
    const point = polar(deg, RING + 3);
    return (
      <path
        key={`kelp-${deg}`}
        d="M0 8 C7 4 9 -3 4 -7 C0 -10 -4 -6 -1 -2"
        transform={`translate(${point.x} ${point.y}) rotate(${deg + 90}) scale(${flip ? -1 : 1} 1)`}
        fill="none"
        stroke="#16a34a"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    );
  };
  return (
    <>
      <defs>
        <linearGradient id="fx-ocean-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38e1d4" />
          <stop offset="55%" stopColor="#0ea5b7" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <radialGradient id="fx-pearl-grad" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="#fbcfe8" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </radialGradient>
      </defs>
      <g transform={`translate(${CENTER} ${CENTER}) scale(1.07) translate(${-CENTER} ${-CENTER})`}>
        <path
          d={CLOUD_PATH}
          fill="url(#fx-ocean-grad)"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </g>
      {/* Foam stitching + wave crests along the bottom rim. */}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING - 2}
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeDasharray="0.5 6"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M30 114 q10 -8 20 0 q10 8 20 0 q10 -8 20 0"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M40 122 q9 -6 18 0 q9 6 18 0"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.4"
      />
      {/* Rising bubbles with a highlight bite. */}
      {[
        { deg: 15, r: 3.4 },
        { deg: 75, r: 2.4 },
        { deg: 140, r: 4.2 },
        { deg: 205, r: 2.8 },
        { deg: 265, r: 3.8 },
        { deg: 320, r: 2.2 },
      ].map(({ deg, r }, i) => {
        const point = polar(deg, RING + 9);
        return (
          <g key={`bubble-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-bubble-rise" : undefined}
              style={animated ? { animationDelay: `${i * 0.55}s` } : undefined}
            >
              <circle r={r} fill="#ffffff" fillOpacity="0.55" stroke={INK} strokeWidth="1.3" />
              <circle cx={-r * 0.32} cy={-r * 0.32} r={r * 0.34} fill="#ffffff" />
            </g>
          </g>
        );
      })}
      {/* Pearls resting on the lower rim. */}
      {[58, 90, 122].map((deg) => {
        const point = polar(deg, RING - 1);
        return (
          <circle
            key={`pearl-${deg}`}
            cx={point.x}
            cy={point.y}
            r="3"
            fill="url(#fx-pearl-grad)"
            stroke={INK}
            strokeWidth="1.3"
          />
        );
      })}
      {/* Starfish riding the top-right. */}
      {(() => {
        const point = polar(-52, RING + 5);
        return (
          <g transform={`translate(${point.x} ${point.y}) rotate(18)`}>
            <polygon
              points={starPoints(9, 4.4)}
              fill="#fb923c"
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx={0} cy={0.5} r="1.1" fill={INK} opacity="0.4" />
            <circle cx={-3.4} cy={-1.4} r="0.8" fill={INK} opacity="0.35" />
            <circle cx={3.2} cy={2.2} r="0.8" fill={INK} opacity="0.35" />
          </g>
        );
      })()}
      {kelp(112, false)}
      {kelp(68, true)}
    </>
  );
}

function Sakura({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="fx-sakura-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffd6e8" />
          <stop offset="55%" stopColor="#f9a8d4" />
          <stop offset="100%" stopColor="#f472b6" />
        </linearGradient>
      </defs>
      {/* Outer petal ring turning one way, inner ring counter-turning. */}
      <g className={animated ? "fx-spin-slow" : undefined}>
        {Array.from({ length: 10 }, (_, i) => i * 36).map((deg) => (
          <g
            key={`petal-${deg}`}
            transform={`rotate(${deg} ${CENTER} ${CENTER}) translate(${CENTER} ${CENTER - RING - 2})`}
          >
            <path d={PETAL} fill="url(#fx-sakura-grad)" stroke="#831843" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M0 -10 L0 -4" stroke="#9d2c5f" strokeWidth="1.2" opacity="0.7" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <g className={animated ? "fx-spin-rev" : undefined}>
        {Array.from({ length: 8 }, (_, i) => i * 45 + 22.5).map((deg) => (
          <g
            key={`petal-in-${deg}`}
            transform={`rotate(${deg} ${CENTER} ${CENTER}) translate(${CENTER} ${CENTER - RING + 12}) scale(0.62)`}
          >
            <path d={PETAL} fill="#ffe4f1" stroke="#831843" strokeWidth="2" strokeLinejoin="round" opacity="0.9" />
          </g>
        ))}
      </g>
      {/* Loose petals drifting off the ring. */}
      {[40, 130, 300].map((deg, i) => {
        const point = polar(deg, RING + 11);
        return (
          <g key={`loose-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-sakura-fall" : undefined}
              style={animated ? { animationDelay: `${i * 1.1}s` } : undefined}
            >
              <path
                d={PETAL}
                transform={`rotate(${deg + 40}) scale(0.8)`}
                fill="#fbcfe8"
                stroke="#831843"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })}
      {/* Dew drops catching the light. */}
      {[80, 170, 260, 340].map((deg) => {
        const point = polar(deg, RING - 3);
        return (
          <circle key={`dew-${deg}`} cx={point.x} cy={point.y} r="1.4" fill="#ffffff" opacity="0.9" />
        );
      })}
    </>
  );
}

function NeonCyber({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="fx-neon-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="50%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
        <filter id="fx-neon-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#fx-neon-glow)">
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING + 7}
          fill="none"
          stroke="url(#fx-neon-grad)"
          strokeWidth="3.2"
          strokeDasharray="26 9"
          strokeLinecap="round"
        />
      </g>
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING - 3}
        fill="none"
        stroke="#22d3ee"
        strokeWidth="1.8"
        strokeDasharray="2 6"
        strokeLinecap="round"
        opacity="0.8"
      />
      {/* Corner brackets framing the ring. */}
      {[45, 135, 225, 315].map((deg) => {
        const point = polar(deg, RING + 14);
        return (
          <path
            key={`bracket-${deg}`}
            d="M-7 7 V-2 Q-7 -7 -2 -7 H7"
            transform={`translate(${point.x} ${point.y}) rotate(${deg + 135})`}
            fill="none"
            stroke="#ec4899"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        );
      })}
      {/* Scanning arc with a fading trail, sweeping the ring. */}
      <g className={animated ? "fx-neon-scan" : undefined}>
        <g filter="url(#fx-neon-glow)">
          <path d={arcPath(RING + 7, -24, 24)} fill="none" stroke="#67e8f9" strokeWidth="4.5" strokeLinecap="round" />
          <path d={arcPath(RING + 7, -52, -30)} fill="none" stroke="#67e8f9" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
          <path d={arcPath(RING + 7, -76, -58)} fill="none" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" opacity="0.22" />
        </g>
      </g>
      {/* Circuit nodes budding off the ring. */}
      {[100, 190, 310].map((deg) => {
        const inner = polar(deg, RING - 3);
        const mid = polar(deg, RING + 3);
        return (
          <g key={`node-${deg}`}>
            <path
              d={`M${inner.x.toFixed(1)} ${inner.y.toFixed(1)} L${mid.x.toFixed(1)} ${mid.y.toFixed(1)}`}
              stroke="#22d3ee"
              strokeWidth="1.8"
            />
            <circle cx={mid.x} cy={mid.y} r="5" fill="none" stroke="#22d3ee" strokeWidth="1.2" opacity="0.8" />
            <circle cx={mid.x} cy={mid.y} r="2.4" fill="#22d3ee" />
          </g>
        );
      })}
      {/* Energy bolt riding the top. */}
      {(() => {
        const point = polar(-90, RING + 7);
        return (
          <polygon
            points="-1,-8 4,-1 1,-1 2,8 -4,0 -1,0"
            transform={`translate(${point.x} ${point.y}) rotate(14)`}
            fill="#facc15"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        );
      })()}
    </>
  );
}

function RoyalGold({ animated }: { animated: boolean }) {
  const gemColors = ["#e11d48", "#2563eb", "#059669", "#e11d48", "#2563eb"];
  return (
    <>
      <defs>
        <linearGradient id="fx-gold-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f9e08a" />
          <stop offset="45%" stopColor="#f5b301" />
          <stop offset="75%" stopColor="#b8860b" />
          <stop offset="100%" stopColor="#f6d365" />
        </linearGradient>
      </defs>
      <g transform={`translate(${CENTER} ${CENTER}) scale(1.05) translate(${-CENTER} ${-CENTER})`}>
        <path
          d={CLOUD_PATH}
          fill="url(#fx-gold-grad)"
          stroke="#5b3a00"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </g>
      {/* Crown points with orb tips. */}
      {Array.from({ length: 8 }, (_, i) => i * 45).map((deg) => {
        const point = polar(deg, RING + 3);
        return (
          <g key={`crown-${deg}`} transform={`translate(${point.x} ${point.y}) rotate(${deg + 90})`}>
            <path
              d="M-5 4 L0 -7 L5 4 Z"
              fill="url(#fx-gold-grad)"
              stroke="#5b3a00"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx={0} cy={-8.4} r="2" fill="#fff7cc" stroke="#5b3a00" strokeWidth="1.2" />
          </g>
        );
      })}
      {/* Filigree dotted inner ring with diamonds between the gems. */}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING - 9}
        fill="none"
        stroke="#fff3c4"
        strokeWidth="1.6"
        strokeDasharray="1 7"
        strokeLinecap="round"
        opacity="0.9"
      />
      {[54, 126, 198, 270, 342].map((deg) => {
        const point = polar(deg, RING - 5);
        return (
          <path
            key={`diamond-${deg}`}
            d="M0 -4 L3 0 L0 4 L-3 0 Z"
            transform={`translate(${point.x} ${point.y}) rotate(${deg})`}
            fill="#fff3c4"
            stroke="#5b3a00"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        );
      })}
      {/* Faceted gems seated in the gold. */}
      {[18, 90, 162, 234, 306].map((deg, i) => {
        const point = polar(deg, RING - 1);
        return (
          <g key={`gem-${deg}`} transform={`translate(${point.x} ${point.y}) rotate(${deg + 90})`}>
            <polygon
              points={gemPoints(7.5)}
              fill={gemColors[i % gemColors.length]}
              stroke="#fff8e1"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M0 -7.5 V7.5 M-6.5 -3.7 H6.5"
              stroke="#ffffff"
              strokeWidth="0.9"
              opacity="0.5"
            />
          </g>
        );
      })}
      {/* Twinkling glints. */}
      {[70, 205, 325].map((deg, i) => {
        const point = polar(deg, RING + 9);
        return (
          <g key={`glint-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-chubby-sparkle" : undefined}
              style={animated ? { animationDelay: `${i * 0.6}s` } : undefined}
            >
              <path
                d="M0 -6 L1.8 -1.8 L6 0 L1.8 1.8 L0 6 L-1.8 1.8 L-6 0 L-1.8 -1.8 Z"
                fill="#ffe98a"
                stroke="#5b3a00"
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

function Galaxy({ animated }: { animated: boolean }) {
  const planet = polar(52, RING + 2);
  const shooter = polar(212, RING + 8);
  return (
    <>
      <defs>
        <linearGradient id="fx-galaxy-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="50%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
        <radialGradient id="fx-galaxy-planet" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="60%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </radialGradient>
        <linearGradient id="fx-shoot-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id="fx-soft-blur" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      {/* Nebula clouds blooming behind the ring. */}
      <g filter="url(#fx-soft-blur)" opacity="0.4">
        <ellipse cx={CENTER - 34} cy={CENTER - 38} rx="24" ry="13" fill="#a855f7" transform={`rotate(-24 ${CENTER - 34} ${CENTER - 38})`} />
        <ellipse cx={CENTER + 38} cy={CENTER + 6} rx="20" ry="11" fill="#ec4899" transform={`rotate(18 ${CENTER + 38} ${CENTER + 6})`} />
        <ellipse cx={CENTER - 8} cy={CENTER + 42} rx="22" ry="12" fill="#3b82f6" transform={`rotate(-8 ${CENTER - 8} ${CENTER + 42})`} />
      </g>
      {/* Main gradient ring + counter-rotating star-dust ring. */}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RING + 2}
        fill="none"
        stroke="url(#fx-galaxy-grad)"
        strokeWidth="5"
        opacity="0.95"
      />
      <g className={animated ? "fx-spin-rev" : undefined}>
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING + 11}
          fill="none"
          stroke="#c4b5fd"
          strokeWidth="1.6"
          strokeDasharray="2 7"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>
      {/* Starfield. */}
      {[
        { deg: 10, r: 1.6, d: RING + 7 },
        { deg: 45, r: 1.1, d: RING - 6 },
        { deg: 80, r: 1.9, d: RING + 6 },
        { deg: 120, r: 1.2, d: RING - 5 },
        { deg: 160, r: 1.5, d: RING + 8 },
        { deg: 200, r: 1.1, d: RING - 6 },
        { deg: 235, r: 1.8, d: RING + 7 },
        { deg: 270, r: 1.2, d: RING - 5 },
        { deg: 305, r: 1.6, d: RING + 6 },
        { deg: 335, r: 1.2, d: RING - 6 },
      ].map(({ deg, r, d }, i) => {
        const point = polar(deg, d);
        return (
          <g
            key={`gstar-${deg}`}
            className={animated ? "fx-float-up" : undefined}
            style={animated ? { animationDelay: `${i * 0.4}s` } : undefined}
          >
            <circle cx={point.x} cy={point.y} r={r} fill="#ffffff" />
          </g>
        );
      })}
      {[36, 178, 288].map((deg, i) => {
        const point = polar(deg, RING + 4);
        return (
          <g key={`gwin-${deg}`} transform={`translate(${point.x} ${point.y})`}>
            <g
              className={animated ? "fx-chubby-sparkle" : undefined}
              style={animated ? { animationDelay: `${i * 0.7}s` } : undefined}
            >
              <path
                d="M0 -6.4 L1.9 -1.9 L6.4 0 L1.9 1.9 L0 6.4 L-1.9 1.9 L-6.4 0 L-1.9 -1.9 Z"
                fill="#ffffff"
                stroke="#312e81"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })}
      {/* Ringed planet riding the lower-right. */}
      <g transform={`translate(${planet.x} ${planet.y}) rotate(-18)`}>
        <ellipse rx="12" ry="3.4" fill="none" stroke="#c4b5fd" strokeWidth="2" />
        <circle r="6" fill="url(#fx-galaxy-planet)" stroke={INK} strokeWidth="1.6" />
        <path
          d="M-12 0 A12 3.4 0 0 0 12 0"
          fill="none"
          stroke="#ddd6fe"
          strokeWidth="2"
        />
        <circle cx={-2} cy={-2} r="1.4" fill="#ffffff" opacity="0.7" />
      </g>
      {/* Shooting star looping across the top-left. */}
      <g transform={`translate(${shooter.x} ${shooter.y})`}>
        <g className={animated ? "fx-shooting" : undefined}>
          <g transform="rotate(35)">
            <path d="M0 0 L-19 -6" stroke="url(#fx-shoot-grad)" strokeWidth="3" strokeLinecap="round" />
            <circle r="2.8" fill="#ffffff" stroke={INK} strokeWidth="1.2" />
          </g>
        </g>
      </g>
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
        {variant === "deepocean" && <DeepOcean animated={animated} />}
        {variant === "sakura" && <Sakura animated={animated} />}
        {variant === "neoncyber" && <NeonCyber animated={animated} />}
        {variant === "royalgold" && <RoyalGold animated={animated} />}
        {variant === "galaxy" && <Galaxy animated={animated} />}
      </svg>
    </span>
  );
}
