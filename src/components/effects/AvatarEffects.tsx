import { cn } from "@/lib/utils";
import "./effects.css";

/**
 * Discord-style avatar decorations, designed fresh after the old set was
 * retired. Outer glowing rings layered over orbiting bits — Discord's shop
 * look — drawn as code-only SVG on transparency: no plate ever shows and the
 * photo in the middle is never touched.
 *
 * Every variant lives in a 140 viewBox around `CENTER`, so the saved photo
 * shows through the middle untouched and the art overhangs the avatar by 20%
 * on each side. Motion is transform/opacity only and stops for reduced
 * motion (see effects.css).
 */
export type AvatarFxVariant =
  | "crt"
  | "ember-crown"
  | "aura-ring"
  | "neon-grid"
  | "lunar-eclipse"
  | "storm-violet"
  | "golden-hour"
  | "yeah-dude";

const CENTER = 70;
const RING = 55.5;
const INK = "#0a0a0b";

function polar(angleDeg: number, radius: number) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: CENTER + Math.cos(a) * radius, y: CENTER + Math.sin(a) * radius };
}

function sparklePath(r: number) {
  return `M0 ${-r} L${r * 0.28} ${-r * 0.28} L${r} 0 L${r * 0.28} ${r * 0.28} L0 ${r} L${-r * 0.28} ${r * 0.28} L${-r} 0 L${-r * 0.28} ${-r * 0.28} Z`;
}

function orbiterRow(angles: number[], radius: number, children: (deg: number, i: number) => React.ReactNode) {
  return angles.map((deg, i) => {
    const p = polar(deg, radius);
    return (
      <g key={`${deg}-${radius}`}>
        <g transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${deg + 90})`}>{children(deg, i)}</g>
      </g>
    );
  });
}

/**
 * CRT Static — scanlines and a green glow ring with a glitch glint. The
 * Discord "terminal" look: dark glass ring, lime-green screen glow, RGB-split
 * fringes and a scanning dash that sweeps the rim.
 */
function Crt({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <filter id="fx2-crt-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="fx2-crt-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7CFC9A" />
          <stop offset="55%" stopColor="#39d353" />
          <stop offset="100%" stopColor="#0f9d58" />
        </linearGradient>
      </defs>
      <g filter="url(#fx2-crt-glow)">
        <circle cx={CENTER} cy={CENTER} r={RING + 5} fill="none" stroke="#39d353" strokeWidth="3" strokeDasharray="18 8" strokeLinecap="round" />
        <circle cx={CENTER} cy={CENTER} r={RING + 5} fill="none" stroke="url(#fx2-crt-grad)" strokeWidth="1.6" opacity="0.7" />
      </g>
      {/* Scanline cuts around the rim. */}
      {Array.from({ length: 24 }, (_, i) => i * 15).map((deg) => {
        const inner = polar(deg, RING + 1);
        const outer = polar(deg, RING + 10);
        return <path key={deg} d={`M${inner.x.toFixed(1)} ${inner.y.toFixed(1)} L${outer.x.toFixed(1)} ${outer.y.toFixed(1)}`} stroke="#39d353" strokeWidth="1.4" opacity="0.55" strokeLinecap="round" />;
      })}
      {/* RGB split arcs. */}
      <circle cx={CENTER - 1.4} cy={CENTER} r={RING - 3} fill="none" stroke="#ff2d55" strokeWidth="2" strokeDasharray="40 300" strokeLinecap="round" opacity="0.8" />
      <circle cx={CENTER + 1.4} cy={CENTER} r={RING - 3} fill="none" stroke="#22d3ee" strokeWidth="2" strokeDasharray="40 300" strokeDashoffset="-40" strokeLinecap="round" opacity="0.8" />
      {/* Signal bars that bounce like an old TV test card. */}
      {["#ff2d55", "#ffcc00", "#39d353", "#3b82f6", "#b388ff"].map((c, i) => {
        const p = polar(215 + i * 9, RING + 2);
        return (
          <g key={c}>
            <g className={animated ? "fx2-bounce-y" : undefined} style={animated ? { animationDelay: `${i * 0.22}s` } : undefined}>
              <rect x={p.x - 1.6} y={p.y - 3} width="3.2" height="6" rx="1.2" fill={c} stroke={INK} strokeWidth="0.8" />
            </g>
          </g>
        );
      })}
      {/* Play triangle glitch block at the top. */}
      <g transform={`translate(${polar(-90, RING + 6).x.toFixed(1)} ${polar(-90, RING + 6).y.toFixed(1)})`}>
        <g className={animated ? "fx2-glitch-jitter" : undefined}>
          <path d="M-4 -6 L6 0 L-4 6 Z" fill="#7CFC9A" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M-4 -6 L6 0 L-4 6 Z" transform="translate(2.4 0)" fill="none" stroke="#ff2d55" strokeWidth="1.2" opacity="0.7" />
        </g>
      </g>
      {/* Glowing sweep dot that orbits. */}
      <g className={animated ? "fx2-spin-orbit" : undefined}>
        <circle cx={CENTER} cy={CENTER - RING - 5} r="3.4" fill="#d9ffe2" stroke="#0f9d58" strokeWidth="1.4" />
      </g>
    </>
  );
}

/**
 * Ember Crown — a crown of flame tongues and rising embers. Discord's
 * "legendary flame" look: warm glow halo, orange-red tongues licking the rim,
 * sparks drifting up.
 */
function EmberCrown({ animated }: { animated: boolean }) {
  const FLAME = "M0 -12 C4.5 -5.5 7 -1.5 7 3 C7 7.6 3.8 10.6 0 10.6 C-3.8 10.6 -7 7.6 -7 3 C-7 -1.5 -4.2 -5.5 0 -12 Z";
  return (
    <>
      <defs>
        <linearGradient id="fx2-flame-grad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ff3d00" />
          <stop offset="55%" stopColor="#ff7a00" />
          <stop offset="100%" stopColor="#ffd23d" />
        </linearGradient>
        <radialGradient id="fx2-ember-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#ff7a00" stopOpacity="0" />
          <stop offset="68%" stopColor="#ff7a00" stopOpacity="0" />
          <stop offset="85%" stopColor="#ff7a00" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#ff7a00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r="69" fill="url(#fx2-ember-halo)" />
      <circle cx={CENTER} cy={CENTER} r={RING + 4} fill="none" stroke="#ff8a3d" strokeWidth="2" strokeDasharray="0.5 7" strokeLinecap="round" opacity="0.65" />
      {orbiterRow([8, 48, 88, 128, 168, 208, 248, 288, 328], RING + 2, (deg, i) => (
        <g>
          <g className={animated ? "fx2-flicker-a" : undefined} style={animated ? { animationDelay: `${i * 0.16}s` } : undefined}>
            <path d={FLAME} fill="url(#fx2-flame-grad)" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
            <path d={FLAME} transform="translate(0 3) scale(0.55)" fill="#ffd23d" />
            <path d={FLAME} transform="translate(0 5) scale(0.3)" fill="#fff3c4" />
          </g>
        </g>
      ))}
      {[30, 100, 160, 230, 300, 345].map((deg, i) => {
        const p = polar(deg, RING + 12);
        return (
          <g key={deg}>
            <g className={animated ? "fx2-float-up" : undefined} style={animated ? { animationDelay: `${i * 0.5}s` } : undefined}>
              <circle cx={p.x} cy={p.y} r="1.8" fill={i % 2 ? "#ffc93d" : "#ff8a3d"} opacity={0.95 - i * 0.08} />
            </g>
          </g>
        );
      })}
      {/* Crown gem at the top. */}
      <g transform={`translate(${polar(-90, RING + 8).x.toFixed(1)} ${polar(-90, RING + 8).y.toFixed(1)}) rotate(45)`}>
        <rect x="-4.4" y="-4.4" width="8.8" height="8.8" rx="2" fill="#ffcf3d" stroke={INK} strokeWidth="1.4" />
        <circle r="1.6" fill="#fff7cc" />
      </g>
    </>
  );
}

/**
 * Aura Ring — the plainest Discord frame: one glowing gradient ring with a
 * soft outer halo and a comet arc. Calm, premium, goes with any photo.
 */
function AuraRing({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="fx2-aura-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c9ff3d" />
          <stop offset="50%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        <radialGradient id="fx2-aura-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#c9ff3d" stopOpacity="0" />
          <stop offset="72%" stopColor="#c9ff3d" stopOpacity="0" />
          <stop offset="84%" stopColor="#c9ff3d" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#c9ff3d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r="69" fill="url(#fx2-aura-halo)" />
      <circle cx={CENTER} cy={CENTER} r={RING + 3} fill="none" stroke="url(#fx2-aura-grad)" strokeWidth="4" strokeLinecap="round" />
      <circle cx={CENTER} cy={CENTER} r={RING - 3} fill="none" stroke="#ffffff" strokeWidth="1.2" strokeDasharray="1 8" strokeLinecap="round" opacity="0.75" />
      {/* Comet arc with a fading tail that sweeps around. */}
      <g className={animated ? "fx2-spin-orbit" : undefined}>
        <circle cx={CENTER} cy={CENTER - RING - 3} r="4" fill="#ffffff" stroke="url(#fx2-aura-grad)" strokeWidth="2" />
        <path d={`M${CENTER - 2} ${CENTER - RING - 17} A${RING + 15} ${RING + 15} 0 0 0 ${CENTER - 20} ${CENTER - RING - 12}`} fill="none" stroke="#c9ff3d" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
      </g>
      {[140, 255, 330].map((deg, i) => {
        const p = polar(deg, RING + 8);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
            <g className={animated ? "fx2-twinkle" : undefined} style={animated ? { animationDelay: `${i * 0.8}s` } : undefined}>
              <path d={sparklePath(6)} fill="#eaffd1" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}
    </>
  );
}

/**
 * Neon Grid — cyberpunk tech ring: segmented cyan-magenta ring, corner
 * brackets, nodes and a scanning arc. Discord's "cyber" look, harder edges.
 */
function NeonGrid({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="fx2-neon-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="52%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
        <filter id="fx2-neon-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#fx2-neon-glow)">
        <circle cx={CENTER} cy={CENTER} r={RING + 7} fill="none" stroke="url(#fx2-neon-grad)" strokeWidth="3.4" strokeDasharray="24 8" strokeLinecap="round" className={animated ? "fx2-spin-slow" : undefined} style={{ transformOrigin: "70px 70px" }} />
      </g>
      <circle cx={CENTER} cy={CENTER} r={RING - 4} fill="none" stroke="#22d3ee" strokeWidth="1.6" strokeDasharray="2 6" strokeLinecap="round" opacity="0.75" />
      {[45, 135, 225, 315].map((deg) => {
        const p = polar(deg, RING + 15);
        return <path key={deg} d="M-8 8 V-2 Q-8 -8 -2 -8 H8" transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg + 135})`} fill="none" stroke="#ec4899" strokeWidth="2.6" strokeLinecap="round" />;
      })}
      {/* Scanning arc with a trail. */}
      <g className={animated ? "fx2-spin-orbit" : undefined}>
        <g filter="url(#fx2-neon-glow)">
          <path d={`M${CENTER - 16} ${CENTER - RING - 8} A${RING + 8} ${RING + 8} 0 0 1 ${CENTER + 18} ${CENTER - RING - 6}`} fill="none" stroke="#67e8f9" strokeWidth="4.4" strokeLinecap="round" />
          <path d={`M${CENTER - 34} ${CENTER - RING - 2} A${RING + 8} ${RING + 8} 0 0 1 ${CENTER - 18} ${CENTER - RING + 4}`} fill="none" stroke="#67e8f9" strokeWidth="2.6" strokeLinecap="round" opacity="0.4" />
        </g>
      </g>
      {/* Circuit nodes budding off the ring. */}
      {[95, 185, 305].map((deg) => {
        const a = polar(deg, RING - 4);
        const b = polar(deg, RING + 3);
        const c = polar(deg, RING + 12);
        return (
          <g key={deg}>
            <path d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${c.x.toFixed(1)} ${c.y.toFixed(1)}`} stroke="#22d3ee" strokeWidth="1.8" />
            <circle cx={b.x} cy={b.y} r="5" fill="none" stroke="#22d3ee" strokeWidth="1.2" opacity="0.8" />
            <circle cx={c.x} cy={c.y} r="2.6" fill="#22d3ee" />
          </g>
        );
      })}
      <g transform={`translate(${polar(-90, RING + 7).x.toFixed(1)} ${polar(-90, RING + 7).y.toFixed(1)}) rotate(14)`}>
        <polygon points="-1,-9 4.5,-1 1,-1 2,9 -4.5,0 -1,0" fill="#facc15" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      </g>
    </>
  );
}

/**
 * Lunar Eclipse — a dark eclipse disc with a corona ring, a crescent moon and
 * orbiting stars. Night-sky Discord look, quiet and deep.
 */
function LunarEclipse({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <radialGradient id="fx2-eclipse-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0" />
          <stop offset="70%" stopColor="#e2e8f0" stopOpacity="0" />
          <stop offset="82%" stopColor="#e2e8f0" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fx2-moon-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r="69" fill="url(#fx2-eclipse-halo)" />
      {/* Corona rays. */}
      <g className={animated ? "fx2-spin-rev" : undefined} style={{ transformOrigin: "70px 70px" }}>
        {Array.from({ length: 16 }, (_, i) => i * 22.5).map((deg) => {
          const a = polar(deg, RING + 1);
          const b = polar(deg, RING + 10);
          return <path key={deg} d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" opacity="0.7" />;
        })}
      </g>
      <circle cx={CENTER} cy={CENTER} r={RING + 2} fill="none" stroke="#0f172a" strokeWidth="5" />
      <circle cx={CENTER} cy={CENTER} r={RING - 1} fill="none" stroke="url(#fx2-moon-grad)" strokeWidth="2" opacity="0.9" />
      {/* Crescent moon riding the rim. */}
      <g transform={`translate(${polar(-52, RING + 6).x.toFixed(1)} ${polar(-52, RING + 6).y.toFixed(1)}) rotate(24)`}>
        <path d="M5.5 -8.5 A9 9 0 1 0 5.5 8.5 A7.2 7.2 0 1 1 5.5 -8.5 Z" fill="url(#fx2-moon-grad)" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      </g>
      {/* Orbiting star specks. */}
      <g className={animated ? "fx2-spin-orbit" : undefined}>
        {[35, 155, 275].map((deg) => {
          const p = polar(deg, RING + 9);
          return <circle key={deg} cx={p.x} cy={p.y} r="2.2" fill="#ffffff" stroke={INK} strokeWidth="0.9" />;
        })}
      </g>
      {[70, 200, 320].map((deg, i) => {
        const p = polar(deg, RING - 5);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
            <g className={animated ? "fx2-twinkle" : undefined} style={animated ? { animationDelay: `${i * 0.7}s` } : undefined}>
              <path d={sparklePath(5.4)} fill="#f8fafc" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}
    </>
  );
}

/**
 * Storm Violet — a charged violet storm ring with a bolt heart. Discord's
 * "storm" look: deep purple glow, crackling arcs and a bolt gem on top.
 */
function StormViolet({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <radialGradient id="fx2-storm-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0" />
          <stop offset="70%" stopColor="#8b5cf6" stopOpacity="0" />
          <stop offset="84%" stopColor="#8b5cf6" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fx2-storm-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r="69" fill="url(#fx2-storm-halo)" />
      <circle cx={CENTER} cy={CENTER} r={RING + 3} fill="none" stroke="url(#fx2-storm-grad)" strokeWidth="4" />
      <g className={animated ? "fx2-spin-rev" : undefined} style={{ transformOrigin: "70px 70px" }}>
        <circle cx={CENTER} cy={CENTER} r={RING + 9} fill="none" stroke="#c4b5fd" strokeWidth="1.6" strokeDasharray="3 8" strokeLinecap="round" opacity="0.85" />
      </g>
      {/* Lightning arcs on the rim. */}
      {[60, 170, 280].map((deg, i) => {
        const p = polar(deg, RING + 5);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg + 90})`}>
            <g className={animated ? "fx2-glitch-jitter" : undefined} style={animated ? { animationDelay: `${i * 0.9}s` } : undefined}>
              <polygon points="-1,-9 4.5,-1 1,-1 2,9 -4.5,0 -1,0" fill="#fde68a" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}
      {/* Charge dots that pulse around the ring. */}
      {[15, 75, 135, 195, 255, 315].map((deg, i) => {
        const p = polar(deg, RING - 3);
        return (
          <g key={deg}>
            <g className={animated ? "fx2-pulse-dot" : undefined} style={animated ? { animationDelay: `${i * 0.35}s` } : undefined}>
              <circle cx={p.x} cy={p.y} r="2.4" fill="#ddd6fe" stroke={INK} strokeWidth="1" />
            </g>
          </g>
        );
      })}
      {/* Bolt gem at the top. */}
      <g transform={`translate(${polar(-90, RING + 6).x.toFixed(1)} ${polar(-90, RING + 6).y.toFixed(1)})`}>
        <polygon points="-3,-10 6,-1 1.5,-1 3,10 -6,0 -1.5,0" fill="#facc15" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      </g>
    </>
  );
}

/**
 * Golden Hour — a warm gold filigree ring with crown points and gems.
 * Discord's "royal" look without the clutter: clean gold band, points, glints.
 */
function GoldenHour({ animated }: { animated: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="fx2-gold-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f9e08a" />
          <stop offset="45%" stopColor="#f5b301" />
          <stop offset="78%" stopColor="#b8860b" />
          <stop offset="100%" stopColor="#f6d365" />
        </linearGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r={RING + 3} fill="none" stroke="url(#fx2-gold-grad)" strokeWidth="5" />
      <circle cx={CENTER} cy={CENTER} r={RING - 3} fill="none" stroke="#fff3c4" strokeWidth="1.5" strokeDasharray="1 7" strokeLinecap="round" opacity="0.9" />
      {Array.from({ length: 8 }, (_, i) => i * 45).map((deg) => {
        const p = polar(deg, RING + 4);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg + 90})`}>
            <path d="M-5 4 L0 -7 L5 4 Z" fill="url(#fx2-gold-grad)" stroke="#5b3a00" strokeWidth="1.3" strokeLinejoin="round" />
            <circle cx="0" cy="-8.4" r="2" fill="#fff7cc" stroke="#5b3a00" strokeWidth="1.1" />
          </g>
        );
      })}
      {[36, 144, 252].map((deg, i) => {
        const p = polar(deg, RING - 1);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg + 90})`}>
            <polygon points="0,-6 4.5,0 0,6 -4.5,0" fill={i === 1 ? "#e11d48" : "#2563eb"} stroke="#fff8e1" strokeWidth="1.2" strokeLinejoin="round" />
          </g>
        );
      })}
      {[80, 215, 330].map((deg, i) => {
        const p = polar(deg, RING + 10);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
            <g className={animated ? "fx2-twinkle" : undefined} style={animated ? { animationDelay: `${i * 0.65}s` } : undefined}>
              <path d={sparklePath(5.8)} fill="#ffe98a" stroke="#5b3a00" strokeWidth="1.2" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}
    </>
  );
}

/**
 * Yeah Dude — a chill ring of thumbs-up sparks and a heartbeat pulse. The
 * loud, friendly Discord look: cream ring, lime sparkles, a small heart that
 * beats on top. (Sprite-free — drawn shapes only.)
 */
function YeahDude({ animated }: { animated: boolean }) {
  const HEART = "M0 6.5 C-4.4 3.5 -7 0.9 -7 -1.9 C-7 -4.7 -5 -6.5 -2.6 -6.5 C-1.2 -6.5 -0.3 -5.6 0 -4.9 C0.3 -5.6 1.2 -6.5 2.6 -6.5 C5 -6.5 7 -4.7 7 -1.9 C7 0.9 4.4 3.5 0 6.5 Z";
  return (
    <>
      <circle cx={CENTER} cy={CENTER} r={RING + 3} fill="none" stroke="#f4f1e7" strokeWidth="4.5" />
      <circle cx={CENTER} cy={CENTER} r={RING - 3} fill="none" stroke="#c9ff3d" strokeWidth="1.6" strokeDasharray="1 8" strokeLinecap="round" opacity="0.9" />
      {/* Beating heart gem at the top. */}
      <g transform={`translate(${polar(-90, RING + 5).x.toFixed(1)} ${polar(-90, RING + 5).y.toFixed(1)})`}>
        <g className={animated ? "fx2-heart-beat" : undefined} style={{ transformOrigin: "0px 0px" }}>
          <path d={HEART} fill="#ff5c7a" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="-2.6" cy="-3" r="1.4" fill="#ffffff" opacity="0.8" />
        </g>
      </g>
      {/* Orbiting thumb-sparkles: small lime four-point stars. */}
      {[30, 110, 190, 270, 350].map((deg, i) => {
        const p = polar(deg, RING + 9);
        return (
          <g key={deg} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg + 90})`}>
            <g className={animated ? "fx2-twinkle" : undefined} style={animated ? { animationDelay: `${i * 0.45}s` } : undefined}>
              <path d={sparklePath(6.4)} fill="#c9ff3d" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
            </g>
          </g>
        );
      })}
      {/* EKG pulse line hugging the bottom rim. */}
      <path d="M36 122 L58 122 L64 112 L72 130 L79 118 L84 122 L104 122" fill="none" stroke="#ff5c7a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={animated ? "fx2-pulse-line" : undefined} />
      {[60, 150, 240, 330].map((deg) => {
        const p = polar(deg, RING - 4);
        return <circle key={deg} cx={p.x} cy={p.y} r="1.8" fill="#f4f1e7" stroke={INK} strokeWidth="0.9" />;
      })}
    </>
  );
}

export function AvatarDecorationSvg({
  variant,
  animated = true,
}: {
  variant: AvatarFxVariant;
  /** Static art (no loops) for reduced-motion members and dense grids. */
  animated?: boolean;
}) {
  return (
    <svg viewBox="0 0 140 140" className="block h-full w-full" focusable="false" aria-hidden="true">
      {variant === "crt" && <Crt animated={animated} />}
      {variant === "ember-crown" && <EmberCrown animated={animated} />}
      {variant === "aura-ring" && <AuraRing animated={animated} />}
      {variant === "neon-grid" && <NeonGrid animated={animated} />}
      {variant === "lunar-eclipse" && <LunarEclipse animated={animated} />}
      {variant === "storm-violet" && <StormViolet animated={animated} />}
      {variant === "golden-hour" && <GoldenHour animated={animated} />}
      {variant === "yeah-dude" && <YeahDude animated={animated} />}
    </svg>
  );
}

/** The frame worn around an avatar, or nothing when the slug has no art. */
export function AvatarDecorationArtNew({
  variant,
  animated = true,
  className,
}: {
  variant: AvatarFxVariant;
  animated?: boolean;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute -inset-[20%] block", className)}>
      <AvatarDecorationSvg variant={variant} animated={animated} />
    </span>
  );
}
