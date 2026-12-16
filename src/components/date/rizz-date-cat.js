/**
 * Rizz Date cat: a hand-drawn SVG rig that perches on the Date pill.
 * Vanilla JS + CSS, no dependencies, about 8 KB gzipped.
 * Only transform and opacity are animated. Follows prefers-reduced-motion and
 * the app-wide [data-reduced-motion="true"] setting (static pose, blink only).
 *
 *   const cat = createRizzDateCat();
 *   cat.mount(container);        // container is anchored at the pill's top-center
 *   cat.pounce();                // call when the dot lights up or a match arrives
 *   cat.setMood("happy");        // "happy" | "idle"
 *   cat.destroy();
 *
 * @typedef {"idle" | "happy"} RizzDateCatMood
 * @typedef {Object} RizzDateCat
 * @property {(container: Element) => void} mount
 * @property {() => Promise<void>} pounce
 * @property {(mood: RizzDateCatMood) => void} setMood
 * @property {() => void} destroy
 * @typedef {Object} RizzDateCatOptions
 * @property {Element | string | null} [dot] Red notification dot to watch. Auto-finds `.date-chip__spark` when omitted.
 * @property {boolean} [tilt] Set true only after the app already has motion permission.
 */

const STYLE_ID = "rizz-date-cat-css";
const CSS = `
.rdc{position:relative;display:block;width:64px;height:58.35px;overflow:visible;pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;outline:none}
.rdc-svg{display:block;width:100%;height:100%;overflow:visible}
.rdc-svg g{transform-box:view-box;transform-origin:0 0}
.rdc:focus-visible .rdc-svg{filter:drop-shadow(0 0 3px #c6ff2e)}
.rdc-fur{fill:#0d0a14}
.rdc-furLine{fill:none;stroke:#0d0a14;stroke-width:9.4;stroke-linecap:round;stroke-linejoin:round}
.rdc-rim{fill:none;stroke:#7c6cff;stroke-linecap:round}
.rdc-mauve{fill:#8a4a6b}
.rdc-lime{fill:#c6ff2e}
.rdc-whisker{fill:none;stroke:#9a8fc8;stroke-width:1;stroke-linecap:round;opacity:.82}
.rdc-happy,.rdc-heartPop,.rdc-bs{opacity:0}
`;

function injectStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

let seq = 0;

function svgMarkup(p) {
  return `<svg class="rdc-svg" viewBox="0 0 136 124" aria-hidden="true" focusable="false">
<defs>
<path id="${p}s" fill="#fff3a0" d="M0-6C.7-2 2-.7 6 0 2 .7.7 2 0 6-.7 2-2 .7-6 0-2-.7-.7-2 0-6Z"/>
<path id="${p}h" fill="#b6ff1a" d="M0 6C-2 4-6 1.8-6-1.4-6-3.8-4.2-5.3-2.3-5.3-1.2-5.3-.4-4.7 0-3.9.4-4.7 1.2-5.3 2.3-5.3 4.2-5.3 6-3.8 6-1.4 6 1.8 2 4 0 6Z"/>
</defs>
<g class="rdc-rig">
 <g class="rdc-tailPar"><g class="rdc-tail">
  <g class="rdc-tailBase">
   <path class="rdc-furLine" d="M80 100C95 108 118 102 123 87 126 78 120 69 110 68"/>
   <path class="rdc-rim" stroke-width="1.7" opacity=".75" d="M86 97.5C98 103 114 98 119.5 87 121.5 82 120.5 76 116.5 72.5"/>
  </g>
  <g class="rdc-tailTip">
   <path class="rdc-furLine" d="M110 68C102 68 98 77 101 84 104 90 111 90 113 84 114 80 110 78 108 81"/>
   <path class="rdc-rim" stroke-width="1.5" opacity=".8" d="M106.5 64.5C100 66.5 96.5 75 98.5 83"/>
  </g>
 </g></g>
 <g class="rdc-bodyPar"><g class="rdc-breath">
  <path class="rdc-fur" d="M48 78C42 85 40 96 45 104 49 110 56 111.5 64 111.5 72 111.5 79 110 84 104 89 96 87 85 80 78Z"/>
  <path fill="#07050c" opacity=".85" d="M50 82C55 88 73 88 79 82 77 90 71 94 64 94 57 94 51 90 50 82Z"/>
  <path fill="#181229" d="M58.5 91C61 89 67 89 69.5 91 71 96 68 103 64 105 60 103 57 96 58.5 91Z"/>
  <path fill="none" stroke="#2f2552" stroke-width="1" stroke-linecap="round" d="M61 96C62 99 63 101 64 103M67 96C66 99 65 101 64 103"/>
  <path class="rdc-rim" stroke-width="2.2" opacity=".9" d="M47 83C42.5 90 42.5 99 46.5 105"/>
  <path class="rdc-rim" stroke-width="1.5" opacity=".4" d="M81 83C84.5 87.5 86 92 86.2 97"/>
  <path class="rdc-fur" d="M44 105.5C46.5 101.5 53.5 102 55.5 107 56.5 111 53.5 113.2 49.5 112.8 45.5 112.4 42.8 109.5 44 105.5Z"/>
  <path class="rdc-fur" d="M87 105.5C84.5 101.5 77.5 102 75.5 107 74.5 111 77.5 113.2 81.5 112.8 85.5 112.4 88.2 109.5 87 105.5Z"/>
  <path fill="none" stroke="#2c224c" stroke-width="1.1" stroke-linecap="round" opacity=".8" d="M47.5 103C50 106 53 108 55 108.4M85.5 103C83 106 80 108 78 108.4"/>
  <path fill="none" stroke="#b6ff1a" stroke-width="4.4" stroke-linecap="round" d="M45.5 82.5C52 89 76 89 82.5 82.5"/>
  <path fill="none" stroke="#5d8a00" stroke-width="1.1" stroke-linecap="round" opacity=".8" d="M48 86.6C54 91.2 74 91.2 80 86.6"/>
  <g class="rdc-tag">
   <circle cx="64" cy="88.6" r="1.7" fill="none" stroke="#d6ff62" stroke-width="1.2"/>
   <circle cx="64" cy="95.2" r="6.7" fill="#b6ff1a" stroke="#0d0a14" stroke-width=".9"/>
   <path class="rdc-fur" d="M61.6 96.7C61.6 94.9 62.8 94 64 94 65.2 94 66.4 94.9 66.4 96.7 66.4 98.2 65.2 99 64 99 62.8 99 61.6 98.2 61.6 96.7Z"/>
   <ellipse class="rdc-fur" cx="60.6" cy="94.3" rx="1" ry="1.25"/>
   <ellipse class="rdc-fur" cx="62.8" cy="92.8" rx="1" ry="1.25"/>
   <ellipse class="rdc-fur" cx="65.5" cy="92.8" rx="1" ry="1.25"/>
   <ellipse class="rdc-fur" cx="67.6" cy="94.3" rx="1" ry="1.25"/>
  </g>
  <g class="rdc-paw">
   <path class="rdc-fur" d="M80 86C87 86 93 91 95 98 97 104 98 111 96 117 94 122.5 86.5 122.5 85.5 117 85 111 84 105 79.5 101Z"/>
   <path class="rdc-rim" stroke-width="1.9" opacity=".85" d="M88 89.5C93 94 95 101 95.5 108 96 113 95.5 117 93.5 120"/>
   <path fill="none" stroke="#07050c" stroke-width="1.2" stroke-linecap="round" opacity=".7" d="M82.5 92C85 97 86.5 102 87.5 108"/>
   <path fill="none" stroke="#4b3b7d" stroke-width="1.2" stroke-linecap="round" d="M88.5 116.2C88.5 118.6 89.1 120.3 90.3 121.4M92.7 116.4C92.7 118.7 91.9 120.3 90.7 121.4"/>
  </g>
  <g class="rdc-headPar"><g class="rdc-headSway">
   <g class="rdc-earL">
    <path class="rdc-fur" d="M36.5 48C31.5 36 31.5 21.5 35.5 8 44.5 13.5 53.5 24 59 37.5Z"/>
    <g class="rdc-innerL">
     <path class="rdc-mauve" d="M39.8 41.5C36.4 32.5 36 22.5 38 14.5 44 19 49.6 27 53.2 36Z"/>
     <path fill="#6b3554" opacity=".8" d="M40.5 38.8C38.4 32.2 38.2 25.6 39.2 20.4 42 23 44.8 27 47 31.4Z"/>
     <path fill="none" stroke="#c184a4" stroke-width="1.1" stroke-linecap="round" opacity=".6" d="M38.6 17.5C37.4 23 37.6 30 39 36"/>
    </g>
    <path class="rdc-rim" stroke-width="2.2" opacity=".95" d="M34.8 37C32.8 28 33.2 18 35.5 10.2"/>
   </g>
   <g class="rdc-earR">
    <path class="rdc-fur" d="M91.5 47.5C96 35.5 96 21 91.5 7.5 83 13.5 75 24 70.5 37.5Z"/>
    <g class="rdc-innerR">
     <path class="rdc-mauve" d="M88 41C91 32 91.2 22 89.2 14 83.4 19 78.6 27 75.6 36Z"/>
     <path fill="#6b3554" opacity=".8" d="M87.2 38.6C89 32 89 25.4 87.8 20 85 23 82.4 27 80.4 31.4Z"/>
     <path fill="none" stroke="#c184a4" stroke-width="1.1" stroke-linecap="round" opacity=".6" d="M89.4 17.5C90.2 23 90 30 88.6 36"/>
    </g>
    <path class="rdc-rim" stroke-width="1.9" opacity=".75" d="M93.8 37C95.6 28 95.4 18 92.6 9.8"/>
   </g>
   <path class="rdc-fur" d="M57.5 32C57 27.4 59.6 24 62.6 21.8 63.6 25 66.2 25.4 69 24.2 68 27.4 67.6 29.2 67.8 31.6Z"/>
   <path class="rdc-fur" d="M36.5 48.5C40 36.5 51 30 64 30.5 77 29.5 88 36.5 91.5 48.5 94.5 50.5 98.5 53.5 102.5 55.2 98.5 57.4 95 57.6 91.5 57 93.5 60.2 97 62.6 100.8 63.8 95.5 65.8 90.5 65.2 86.4 64 84.4 72.4 75.8 79.6 64 79.6 52.2 79.6 43.6 72.4 41.6 64 37.5 65.2 32.5 65.8 27.2 63.8 31 62.6 34.5 60.2 36.5 57 33 57.6 29.5 57.4 25.5 55.2 29.5 53.5 33.5 50.5 36.5 48.5Z"/>
   <path class="rdc-rim" stroke-width="2.4" opacity=".92" d="M39.8 41C45.5 34.4 53.2 31.2 61 31"/>
   <path class="rdc-rim" stroke-width="1.8" opacity=".65" d="M36 50C33.4 51.6 30.8 53.6 28.2 54.8"/>
   <path class="rdc-rim" stroke-width="1.5" opacity=".4" d="M67.4 31C78 30.8 86.6 37 90.2 46"/>
   <path class="rdc-rim" stroke-width="1.5" opacity=".7" d="M59.2 26.2C60.4 24.2 61.5 23 62.6 22.3"/>
   <path fill="none" stroke="#2b2149" stroke-width="1.4" stroke-linecap="round" opacity=".9" d="M38.2 51.8C39.6 55 42 57.4 45 59M89.8 51.8C88.4 55 86 57.4 83 59"/>
   <path fill="none" stroke="#7c6cff" stroke-width="1.1" stroke-linecap="round" opacity=".33" d="M59.8 34.8C59.2 37.4 59.2 39.8 59.7 42M68.2 34.4C68.8 37 68.9 39.4 68.4 41.8"/>
   <ellipse cx="43" cy="68.4" rx="4.2" ry="2" fill="#8a4a6b" opacity=".42"/>
   <ellipse cx="85" cy="68.4" rx="4.2" ry="2" fill="#8a4a6b" opacity=".42"/>
   <g class="rdc-whiskL">
    <path class="rdc-whisker" d="M40 63.6C33 61.4 25 60.8 17 61.4"/>
    <path class="rdc-whisker" d="M38.6 66.8C31 66.4 23 67.4 15 69.4"/>
    <path class="rdc-whisker" d="M40 70C33.4 71.2 27.6 73.4 23 76.4"/>
   </g>
   <g class="rdc-whiskR">
    <path class="rdc-whisker" d="M88 63.6C95 61.4 103 60.8 111 61.4"/>
    <path class="rdc-whisker" d="M89.4 66.8C97 66.4 105 67.4 113 69.4"/>
    <path class="rdc-whisker" d="M88 70C94.6 71.2 100.4 73.4 105 76.4"/>
   </g>
   <g class="rdc-eyesOpen">
    <g class="rdc-eyeL">
     <ellipse cx="49.5" cy="59" rx="10.4" ry="11.2" fill="#c6ff2e" opacity=".12"/>
     <path class="rdc-lime" d="M41 59C42.2 51.5 48.2 47.8 56.2 50.6 58.2 55.5 56.8 64 51.6 67.2 46 68.6 41 65 41 59Z"/>
     <path fill="none" stroke="#eeff9c" stroke-width="1.1" stroke-linecap="round" opacity=".7" d="M45 64.2C47 66.2 49.8 66.8 52.4 65.4"/>
     <g class="rdc-lookL">
      <ellipse cx="49.2" cy="58.8" rx="2.5" ry="6.4" fill="#090711"/>
      <circle cx="46.5" cy="54.6" r="2.1" fill="#fffdf4"/>
      <circle cx="52.1" cy="62.5" r=".9" fill="#fffdf4" opacity=".72"/>
     </g>
    </g>
    <g class="rdc-eyeR">
     <ellipse cx="78.5" cy="59" rx="10.4" ry="11.2" fill="#c6ff2e" opacity=".12"/>
     <path class="rdc-lime" d="M87 59C85.8 51.5 79.8 47.8 71.8 50.6 69.8 55.5 71.2 64 76.4 67.2 82 68.6 87 65 87 59Z"/>
     <path fill="none" stroke="#eeff9c" stroke-width="1.1" stroke-linecap="round" opacity=".7" d="M83 64.2C81 66.2 78.2 66.8 75.6 65.4"/>
     <g class="rdc-lookR">
      <ellipse cx="78.8" cy="58.8" rx="2.5" ry="6.4" fill="#090711"/>
      <circle cx="76.1" cy="54.6" r="2.1" fill="#fffdf4"/>
      <circle cx="81.7" cy="62.5" r=".9" fill="#fffdf4" opacity=".72"/>
     </g>
    </g>
   </g>
   <g class="rdc-happy">
    <path fill="none" stroke="#c6ff2e" stroke-width="3.5" stroke-linecap="round" d="M42.5 62C45 56 52.6 55.6 56.4 61"/>
    <path fill="none" stroke="#c6ff2e" stroke-width="3.5" stroke-linecap="round" d="M85.5 62C83 56 75.4 55.6 71.6 61"/>
   </g>
   <path class="rdc-fur" d="M45.4 50.1C50.3 49.5 54.8 50.9 59.2 54.4L57.6 59.7C54.6 55.8 50.8 53.3 46 52.1Z"/>
   <path class="rdc-fur" d="M82.6 50.1C77.7 49.5 73.2 50.9 68.8 54.4L70.4 59.7C73.4 55.8 77.2 53.3 82 52.1Z"/>
   <path class="rdc-rim" stroke-width="1.2" opacity=".5" d="M43.8 47.6C48.6 46.3 53.6 47.9 57.4 51.2"/>
   <path class="rdc-rim" stroke-width="1.2" opacity=".35" d="M84.2 47.6C79.4 46.3 74.4 47.9 70.6 51.2"/>
   <path fill="#cf7f99" d="M60.7 64.8C62 63.5 66 63.5 67.3 64.8 66.8 67.1 65.3 68.4 64 68.4 62.7 68.4 61.2 67.1 60.7 64.8Z"/>
   <path fill="none" stroke="#ffc3d5" stroke-width=".8" stroke-linecap="round" d="M62.4 64.8C63 64.3 64 64.3 64.6 64.6"/>
   <path fill="none" stroke="#8b79b8" stroke-width="1.25" stroke-linecap="round" d="M64 68.4C64 70.3 62.7 71.8 60.8 71.4M64 68.4C64.2 70.8 66.2 72.2 68.7 71.2 69.8 70.8 70.4 70.1 70.6 69.2"/>
  </g></g>
 </g></g>
 <g class="rdc-extrasPar">
  <g transform="translate(19 21) scale(1.05)"><g class="rdc-spk"><use href="#${p}s"/></g></g>
  <g transform="translate(107 15) scale(.8)"><g class="rdc-spk"><use href="#${p}s"/></g></g>
  <g transform="translate(129 38) scale(.6)"><g class="rdc-spk"><use href="#${p}s"/></g></g>
  <g transform="translate(15 84) scale(.55)"><g class="rdc-spk"><use href="#${p}s"/></g></g>
  <g transform="translate(113 43) scale(.85)"><g class="rdc-heart"><use href="#${p}h"/></g></g>
  <g transform="translate(78 40)"><g class="rdc-heartPop"><use href="#${p}h"/></g></g>
  <g transform="translate(98 92)">
   <g class="rdc-bs"><use href="#${p}s"/></g>
   <g class="rdc-bs"><use href="#${p}s"/></g>
   <g class="rdc-bs"><use href="#${p}s"/></g>
   <g class="rdc-bs"><use href="#${p}s"/></g>
   <g class="rdc-bs"><use href="#${p}s"/></g>
  </g>
 </g>
</g>
</svg>`;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Compose a transform around a viewBox pivot so rotation and scale stay anchored. */
const at = (x, y, t) => `translate(${x}px,${y}px) ${t} translate(${-x}px,${-y}px)`;

const E = {
  soft: "cubic-bezier(.37,0,.63,1)",
  out: "cubic-bezier(.22,1,.36,1)",
  spring: "cubic-bezier(.34,1.56,.64,1)",
  swing: "cubic-bezier(.3,.7,.3,1)",
};

// Sparkle burst vectors: [dx, dy, scale, rotation] in viewBox units.
const BURST = [
  [-24, -18, 1, 18],
  [4, -28, 0.82, -12],
  [24, -20, 0.92, 32],
  [30, 2, 0.66, 58],
  [-12, 13, 0.58, -26],
];

/**
 * @param {RizzDateCatOptions} [options]
 * @returns {RizzDateCat}
 */
export function createRizzDateCat(options = {}) {
  options = options || {};
  const prefix = `rdc${++seq}`;
  let root = null;
  let host = null;
  let io = null;
  let mq = null;
  let mo = null;
  let dotEl = null;
  let mounted = false;
  let destroyed = false;
  let inView = true;
  let tabVisible = true;
  let activeNow = false;
  let reduced = false;
  let baseMood = "idle";
  let transientHappy = false;
  let happyNow = false;
  let happyTimer = 0;
  let resetTimer = 0;
  let pendingPounce = false;
  let pouncing = false;

  // Cached parts.
  let rig, tailPar, tail, tailTip, bodyPar, breath, tag, paw;
  let headPar, headSway, earL, earR, eyesOpen, eyeL, eyeR, lookL, lookR;
  let happyEl, heart, heartPop, extrasPar;
  let eyes = [];
  let spks = [];
  let bursts = [];
  let morphAnims = [];

  const anims = new Set();
  const keyed = new Map();
  const timers = new Map();

  // Pointer, gaze, tilt and parallax state.
  let pointer = null;
  const tilt = { x: 0, y: 0 };
  let tiltOn = false;
  let tiltBound = false;
  let raf = 0;
  let lastTs = 0;
  const lookCur = { x: 0, y: 0 };
  const parCur = { x: 0, y: 0 };

  // ---- Scheduling + WAAPI bookkeeping -------------------------------------

  function later(name, fn, ms) {
    const old = timers.get(name);
    if (old) window.clearTimeout(old);
    timers.set(
      name,
      window.setTimeout(() => {
        timers.delete(name);
        if (activeNow && !destroyed) fn();
      }, ms),
    );
  }

  function clearTimers() {
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
  }

  function anim(el, frames, opts = {}) {
    if (!el) return null;
    const { key, ...rest } = opts;
    if (key) {
      const old = keyed.get(key);
      if (old) {
        old.cancel();
        anims.delete(old);
      }
    }
    const a = el.animate(frames, { fill: "none", ...rest });
    anims.add(a);
    if (key) keyed.set(key, a);
    const clean = () => {
      anims.delete(a);
      if (key && keyed.get(key) === a) keyed.delete(key);
    };
    a.finished.then(clean, clean);
    return a;
  }

  function clearTransforms() {
    for (const el of [
      rig, paw, tail, tailTip, headSway, breath, earL, earR, eyeL, eyeR, tag,
      heart, heartPop, extrasPar, headPar, bodyPar, tailPar, ...spks, ...bursts,
    ]) {
      if (el) el.style.transform = "";
    }
  }

  // ---- 0. Mood: happy swaps the open lime eyes for curved happy arcs -------

  function renderMood(happy, instant, force = false) {
    if (!root || !eyesOpen || !happyEl) return;
    if (!force && happy === happyNow) return;
    const prev = happyNow;
    happyNow = happy;
    root.dataset.mood = happy ? "happy" : "idle";
    morphAnims.forEach((a) => a.cancel());
    morphAnims = [];
    eyesOpen.style.transform = "";
    happyEl.style.transform = "";
    happyEl.style.opacity = "";
    if (instant) {
      if (happy) {
        eyesOpen.style.transform = at(64, 59, "scale(1,.18)");
        happyEl.style.transform = at(64, 59, "scale(1)");
        happyEl.style.opacity = "1";
      }
      return;
    }
    const e0 = prev ? 0.18 : 1, e1 = happy ? 0.18 : 1;
    const o0 = prev ? 1 : 0, o1 = happy ? 1 : 0;
    const s0 = prev ? 1 : 0.72, s1 = happy ? 1 : 0.72;
    morphAnims = [
      eyesOpen.animate(
        [
          { transform: at(64, 59, `scale(1,${e0})`) },
          { transform: at(64, 59, `scale(1,${e1})`) },
        ],
        { duration: 210, easing: happy ? E.spring : E.out, fill: "forwards" },
      ),
      happyEl.animate(
        [
          { opacity: o0, transform: at(64, 59, `scale(${s0})`) },
          { opacity: o1, transform: at(64, 59, `scale(${s1})`) },
        ],
        { duration: 210, easing: happy ? E.spring : E.out, fill: "forwards" },
      ),
    ];
    if (!happy && !reduced && activeNow) scheduleBlink(rnd(900, 2000));
  }

  function applyMood() {
    renderMood(baseMood === "happy" || transientHappy, reduced);
  }

  function cheer(ms = 1500) {
    if (destroyed || reduced) return;
    transientHappy = true;
    applyMood();
    if (happyTimer) window.clearTimeout(happyTimer);
    happyTimer = window.setTimeout(() => {
      happyTimer = 0;
      if (baseMood !== "happy") {
        transientHappy = false;
        applyMood();
      }
    }, ms);
  }

  // ---- 1. Idle breathing: body scale 1 -> 1.02, random cycle + pause -------

  function breathCycle() {
    if (!activeNow || reduced) return;
    const dur = rnd(3000, 4300);
    anim(
      breath,
      [
        { transform: at(64, 112, "scale(1,1)") },
        { transform: at(64, 112, "scale(1.022,1.02)"), offset: 0.5 },
        { transform: at(64, 112, "scale(1,1)") },
      ],
      { duration: dur, easing: E.soft, key: "breath" },
    );
    later("breath", breathCycle, dur + rnd(180, 550));
  }

  // ---- 2. Head micro-sway: small asymmetrical drift, never synced ---------

  function swayCycle() {
    if (!activeNow || reduced) return;
    const dur = rnd(2600, 3800);
    const a = rnd(1.3, 2.1) * (Math.random() < 0.5 ? 1 : -1);
    anim(
      headSway,
      [
        { transform: at(64, 80, "rotate(0deg)") },
        { transform: at(64, 80, `rotate(${a.toFixed(2)}deg)`), offset: 0.42 },
        { transform: at(64, 80, `rotate(${(-a * 0.55).toFixed(2)}deg)`), offset: 0.76 },
        { transform: at(64, 80, "rotate(0deg)") },
      ],
      { duration: dur, easing: E.soft, key: "sway" },
    );
    later("sway", swayCycle, dur + rnd(600, 1500));
  }

  // ---- 3. Tail swish: slow base swing, tip lags behind for follow-through -

  function tailCycle() {
    if (!activeNow || reduced) return;
    const dur = rnd(2400, 3300);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const a = rnd(6, 10) * dir;
    anim(
      tail,
      [
        { transform: at(80, 100, "rotate(0deg)") },
        { transform: at(80, 100, `rotate(${a.toFixed(2)}deg)`), offset: 0.42 },
        { transform: at(80, 100, `rotate(${(-a * 0.7).toFixed(2)}deg)`), offset: 0.78 },
        { transform: at(80, 100, "rotate(0deg)") },
      ],
      { duration: dur, easing: E.swing, key: "tail" },
    );
    anim(
      tailTip,
      [
        { transform: at(110, 68, "rotate(0deg)") },
        { transform: at(110, 68, "rotate(0deg)"), offset: 0.06 },
        { transform: at(110, 68, `rotate(${(a * 1.5).toFixed(2)}deg)`), offset: 0.5 },
        { transform: at(110, 68, `rotate(${(-a * 1.2).toFixed(2)}deg)`), offset: 0.82 },
        { transform: at(110, 68, "rotate(0deg)") },
      ],
      { duration: dur + 240, easing: E.soft, key: "tailTip" },
    );
    later("tail", tailCycle, dur + rnd(1300, 2800));
  }

  // ---- 4. Ear twitch: one random ear at a time, quick flick and settle ----

  function earCycle() {
    if (!activeNow || reduced) return;
    const left = Math.random() < 0.5;
    const el = left ? earL : earR;
    const px = left ? 47 : 81;
    const s = (left ? -1 : 1) * rnd(8, 11);
    anim(
      el,
      [
        { transform: at(px, 43, "rotate(0deg)") },
        { transform: at(px, 43, `rotate(${s.toFixed(2)}deg)`), offset: 0.22 },
        { transform: at(px, 43, `rotate(${(-s * 0.45).toFixed(2)}deg)`), offset: 0.48 },
        { transform: at(px, 43, `rotate(${(s * 0.22).toFixed(2)}deg)`), offset: 0.72 },
        { transform: at(px, 43, "rotate(0deg)") },
      ],
      { duration: 460, easing: E.out, key: "ear" },
    );
    later("ears", earCycle, rnd(4200, 8800));
  }

  // ---- 5. Resident heart float + loose sparkle twinkles -------------------

  function heartCycle() {
    if (!activeNow || reduced) return;
    const dur = rnd(2200, 3400);
    anim(
      heart,
      [
        { transform: "translate(0px,0px) rotate(0deg)" },
        { transform: `translate(0px,-3px) rotate(${rnd(-8, 8).toFixed(1)}deg)`, offset: 0.5 },
        { transform: "translate(0px,0px) rotate(0deg)" },
      ],
      { duration: dur, easing: E.soft, key: "heart" },
    );
    later("heart", heartCycle, dur + rnd(200, 700));
  }

  function sparkleCycle() {
    if (!activeNow || reduced) return;
    const i = Math.floor(Math.random() * spks.length);
    anim(
      spks[i],
      [
        { transform: "scale(1) rotate(0deg)", opacity: 1 },
        { transform: "scale(1.35) rotate(45deg)", opacity: 0.55, offset: 0.45 },
        { transform: "scale(0.9) rotate(90deg)", opacity: 1 },
      ],
      { duration: rnd(900, 1500), easing: "cubic-bezier(.4,0,.2,1)", key: `spk${i}` },
    );
    later("sparkle", sparkleCycle, rnd(650, 1600));
  }

  // ---- 6. Lazy paw tap: draw back, swat toward the dot, settle -------------

  function swingTag(power = 1, dur = 900) {
    if (!tag || reduced) return;
    const a = 24 * power;
    anim(
      tag,
      [
        { transform: at(64, 88, "rotate(0deg)") },
        { transform: at(64, 88, `rotate(${a.toFixed(2)}deg)`), offset: 0.18 },
        { transform: at(64, 88, `rotate(${(-a * 0.7).toFixed(2)}deg)`), offset: 0.42 },
        { transform: at(64, 88, `rotate(${(a * 0.44).toFixed(2)}deg)`), offset: 0.64 },
        { transform: at(64, 88, `rotate(${(-a * 0.2).toFixed(2)}deg)`), offset: 0.82 },
        { transform: at(64, 88, "rotate(0deg)") },
      ],
      { duration: dur, easing: E.soft, key: "tag" },
    );
  }

  function swat(power = 1) {
    const k = (d) => at(81, 88, `rotate(${(d * power).toFixed(2)}deg)`);
    anim(
      paw,
      [
        { transform: k(0) },
        { transform: k(5), offset: 0.18 },
        { transform: k(-36), offset: 0.42 },
        { transform: k(-30), offset: 0.55 },
        { transform: k(4), offset: 0.8 },
        { transform: k(0) },
      ],
      { duration: 1050, easing: E.swing, key: "paw" },
    );
    swingTag(power * 0.7, 820);
  }

  function pawCycle() {
    if (!activeNow || reduced) return;
    if (!pouncing) swat();
    later("paw", pawCycle, rnd(8000, 12000));
  }

  // ---- Sparkle burst + popped heart used on pounce and tap ----------------

  function burst(delay = 0) {
    bursts.forEach((el, i) => {
      const [dx, dy, s, r] = BURST[i];
      anim(
        el,
        [
          { transform: "translate(0px,0px) rotate(0deg) scale(.2)", opacity: 0, offset: 0, easing: "cubic-bezier(.2,.7,.3,1)" },
          { transform: `translate(${(dx * 0.62).toFixed(1)}px,${(dy * 0.62).toFixed(1)}px) rotate(${(r * 0.6).toFixed(1)}deg) scale(${s})`, opacity: 1, offset: 0.36, easing: "cubic-bezier(.3,0,.6,1)" },
          { transform: `translate(${dx}px,${dy}px) rotate(${r * 1.5}deg) scale(${s * 0.55})`, opacity: 0, offset: 1 },
        ],
        { duration: 760, delay: delay + i * 24, easing: E.out },
      );
    });
  }

  function popHeart(delay = 0) {
    anim(
      heartPop,
      [
        { transform: "translate(0px,8px) rotate(-8deg) scale(.25)", opacity: 0, offset: 0, easing: "cubic-bezier(.2,.8,.3,1)" },
        { transform: "translate(-2px,-5px) rotate(4deg) scale(1.08)", opacity: 1, offset: 0.28, easing: "cubic-bezier(.3,0,.5,1)" },
        { transform: "translate(4px,-20px) rotate(10deg) scale(.96)", opacity: 1, offset: 0.64, easing: "cubic-bezier(.4,0,.7,1)" },
        { transform: "translate(10px,-35px) rotate(16deg) scale(.62)", opacity: 0, offset: 1 },
      ],
      { duration: 1050, delay, easing: E.out },
    );
  }

  // ---- 7. Pounce: crouch + wiggle, fast leap with overshoot, squash, burst -

  function doPounce() {
    if (!activeNow || reduced) return Promise.resolve();
    pouncing = true;
    cheer(1050);
    swingTag(1.25, 980);
    popHeart(380);
    burst(840);
    const base = (t) => at(64, 112, t);
    const a = anim(
      rig,
      [
        { transform: base("translate(0px,0px) rotate(0deg) scale(1,1)"), offset: 0, easing: "cubic-bezier(.3,0,.5,1)" },
        { transform: base("translate(0px,5px) rotate(-2.6deg) scale(1.08,.86)"), offset: 0.13, easing: "cubic-bezier(.4,0,.6,1)" },
        { transform: base("translate(0px,5px) rotate(2.8deg) scale(1.09,.85)"), offset: 0.21, easing: "cubic-bezier(.4,0,.6,1)" },
        { transform: base("translate(0px,5px) rotate(-3deg) scale(1.09,.86)"), offset: 0.29, easing: "cubic-bezier(.4,0,.6,1)" },
        { transform: base("translate(0px,5px) rotate(2deg) scale(1.1,.84)"), offset: 0.37, easing: "cubic-bezier(.2,.7,.3,1)" },
        { transform: base("translate(17px,-13px) rotate(4deg) scale(.95,1.07)"), offset: 0.47, easing: "cubic-bezier(.2,.6,.3,1)" },
        { transform: base("translate(28px,-23px) rotate(7deg) scale(.97,1.03)"), offset: 0.56, easing: "cubic-bezier(.35,0,.65,1)" },
        { transform: base("translate(30px,-25px) rotate(8deg) scale(1,1)"), offset: 0.62, easing: "cubic-bezier(.55,0,.85,.45)" },
        { transform: base("translate(4px,1.5px) rotate(-1.2deg) scale(1.1,.85)"), offset: 0.77, easing: "cubic-bezier(.2,.8,.3,1)" },
        { transform: base("translate(1px,-2px) rotate(.6deg) scale(.97,1.04)"), offset: 0.88, easing: E.soft },
        { transform: base("translate(0px,0px) rotate(0deg) scale(1,1)"), offset: 1 },
      ],
      { duration: 1120, key: "rig" },
    );
    if (!a) {
      pouncing = false;
      return Promise.resolve();
    }
    const settle = () => {
      if (keyed.get("rig") === a) pouncing = false;
    };
    return a.finished.then(settle, settle);
  }

  // ---- 8. Tap on the cat: happy squint, heart pops, tag swings, tiny hop --

  function tap() {
    if (destroyed || reduced || !activeNow) return;
    cheer(1500);
    pouncing = false;
    swingTag(1.25, 920);
    popHeart();
    anim(
      rig,
      [
        { transform: at(64, 112, "translate(0px,0px) scale(1,1)"), offset: 0, easing: E.out },
        { transform: at(64, 112, "translate(0px,3px) scale(1.045,.94)"), offset: 0.16, easing: E.spring },
        { transform: at(64, 112, "translate(0px,-7px) rotate(-1.5deg) scale(1.01,1.03)"), offset: 0.5, easing: E.soft },
        { transform: at(64, 112, "translate(0px,0px) rotate(0deg) scale(1,1)"), offset: 1 },
      ],
      { duration: 580, key: "rig" },
    );
  }

  // ---- Blink: random 2.5-6s gap, sometimes a quick double blink -----------

  function blinkOnce() {
    if (!activeNow || happyNow) return;
    eyes.forEach(([eye, cx]) => {
      anim(
        eye,
        [
          { transform: at(cx, 59, "scale(1,1)") },
          { transform: at(cx, 59, "scale(1,.08)"), offset: 0.45 },
          { transform: at(cx, 59, "scale(1,.08)"), offset: 0.55 },
          { transform: at(cx, 59, "scale(1,1)") },
        ],
        { duration: 240, easing: "cubic-bezier(.3,0,.2,1)" },
      );
    });
  }

  function blink() {
    if (!activeNow) return;
    blinkOnce();
    if (!reduced && !happyNow && Math.random() < 0.28) {
      later(
        "blink",
        () => {
          blinkOnce();
          scheduleBlink();
        },
        rnd(130, 190),
      );
    } else {
      scheduleBlink();
    }
  }

  function scheduleBlink(delay = rnd(2500, 6000)) {
    if (activeNow) later("blink", blink, delay);
  }

  // ---- 9. Eye tracking + parallax: pupils watch the dot or the pointer -----

  function findDot() {
    const d = options.dot;
    if (d && typeof d === "object") return d;
    if (typeof d === "string") return document.querySelector(d);
    return (
      host?.closest(".date-chip, [data-date-pill]")?.querySelector(".date-chip__spark, [data-date-dot]") ||
      host?.parentElement?.querySelector(".date-chip__spark, [data-date-dot]") ||
      document.querySelector("[data-date-dot]")
    );
  }

  function applyLook() {
    const t = `translate(${lookCur.x.toFixed(2)}px,${lookCur.y.toFixed(2)}px)`;
    if (lookL) lookL.style.transform = t;
    if (lookR) lookR.style.transform = t;
  }

  function applyParallax() {
    const { x, y } = parCur;
    if (headPar) headPar.style.transform = at(64, 62, `translate(${(x * 3.8).toFixed(2)}px,${(y * 2.5).toFixed(2)}px) rotate(${(x * 1.6).toFixed(2)}deg)`);
    if (bodyPar) bodyPar.style.transform = `translate(${(x * 1.3).toFixed(2)}px,${(y * 0.9).toFixed(2)}px)`;
    if (tailPar) tailPar.style.transform = at(80, 100, `translate(${(-x * 4.2).toFixed(2)}px,${(y * 1.2).toFixed(2)}px) rotate(${(-x * 4).toFixed(2)}deg)`);
    if (extrasPar) extrasPar.style.transform = `translate(${(x * 5.5).toFixed(2)}px,${(y * 3.4).toFixed(2)}px)`;
  }

  function wake() {
    if (!raf && activeNow && !reduced && !destroyed) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function frame(ts) {
    raf = 0;
    if (!activeNow || reduced || destroyed || !root) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(50, Math.max(8, ts - lastTs));
    lastTs = ts;
    const r = root.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.5;

    // Gaze: the pointer wins; otherwise watch the red dot (or its direction).
    let gx, gy;
    if (pointer) {
      gx = clamp((pointer.x - cx) / 40, -1, 1) * 3.4;
      gy = clamp((pointer.y - cy) / 34, -1, 1) * 1.75;
    } else {
      let dx = 30, dy = 30;
      if (!dotEl) dotEl = findDot();
      if (dotEl) {
        const dr = dotEl.getBoundingClientRect();
        if (dr.width || dr.height) {
          dx = dr.left + dr.width * 0.5 - cx;
          dy = dr.top + dr.height * 0.5 - cy;
        }
      }
      gx = clamp(dx / 40, -1, 1) * 3.4;
      gy = clamp(dy / 34, -1, 1) * 1.75;
    }

    // Parallax: pointer across the viewport, or already-allowed device tilt.
    let px = tiltOn ? tilt.x : 0;
    let py = tiltOn ? tilt.y : 0;
    if (pointer) {
      px = clamp((pointer.x / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1);
      py = clamp((pointer.y / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1);
    }
    const f1 = 1 - Math.exp(-dt / 75);
    const f2 = 1 - Math.exp(-dt / 130);
    lookCur.x += (gx - lookCur.x) * f1;
    lookCur.y += (gy - lookCur.y) * f1;
    parCur.x += (px - parCur.x) * f2;
    parCur.y += (py - parCur.y) * f2;
    applyLook();
    applyParallax();
    const moving =
      Math.abs(gx - lookCur.x) + Math.abs(gy - lookCur.y) > 0.015 ||
      Math.abs(px - parCur.x) + Math.abs(py - parCur.y) > 0.004;
    if (moving) raf = requestAnimationFrame(frame);
    else lastTs = 0;
  }

  function onPointer(e) {
    if (!activeNow || reduced) return;
    if (resetTimer) {
      window.clearTimeout(resetTimer);
      resetTimer = 0;
    }
    pointer = { x: e.clientX, y: e.clientY };
    wake();
  }

  function onPtrEnd() {
    if (!pointer) return;
    if (resetTimer) window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      resetTimer = 0;
      pointer = null;
      wake();
    }, 650);
  }

  function onLeave() {
    if (resetTimer) {
      window.clearTimeout(resetTimer);
      resetTimer = 0;
    }
    pointer = null;
    wake();
  }

  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    tilt.x = clamp(e.gamma / 24, -1, 1);
    tilt.y = clamp((e.beta - 45) / 28, -1, 1);
    tiltOn = true;
    wake();
  }

  // ---- 10. Visibility, tab focus and reduced motion pausing ----------------

  function startLoops() {
    if (!activeNow) return;
    clearTimers();
    scheduleBlink(rnd(1600, 3600));
    if (reduced) return;
    breathCycle();
    swayCycle();
    heartCycle();
    later("tail", tailCycle, rnd(500, 1400));
    later("sparkle", sparkleCycle, rnd(400, 1000));
    later("ears", earCycle, rnd(2400, 5200));
    later("paw", pawCycle, rnd(8000, 12000));
  }

  function onPause() {
    clearTimers();
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    anims.forEach((a) => {
      if (a.playState === "running") a.pause();
    });
  }

  function onResume() {
    anims.forEach((a) => {
      if (a.playState === "paused") a.play();
    });
    if (reduced) {
      scheduleBlink(rnd(1400, 3000));
      return;
    }
    wake();
    startLoops();
    if (pendingPounce) {
      pendingPounce = false;
      void doPounce();
    }
  }

  function syncActive() {
    if (!mounted || destroyed) return;
    const next = inView && tabVisible;
    if (next === activeNow) return;
    activeNow = next;
    if (next) onResume();
    else onPause();
  }

  function onVis() {
    tabVisible = !document.hidden;
    syncActive();
  }

  // Reduced motion: static pose, all loops stopped, blink kept alive.
  function wantReduced() {
    return (
      !!(mq && mq.matches) ||
      (typeof document !== "undefined" &&
        document.documentElement.getAttribute("data-reduced-motion") === "true")
    );
  }

  function onMotionChange() {
    const next = wantReduced();
    if (next === reduced) return;
    reduced = next;
    if (!mounted || destroyed) return;
    clearTimers();
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    for (const a of [...anims]) a.cancel();
    anims.clear();
    keyed.clear();
    morphAnims.forEach((a) => a.cancel());
    morphAnims = [];
    clearTransforms();
    pouncing = false;
    pendingPounce = false;
    lookCur.x = lookCur.y = 0;
    parCur.x = parCur.y = 0;
    applyLook();
    applyParallax();
    renderMood(baseMood === "happy" || transientHappy, reduced, true);
    if (activeNow) {
      if (reduced) scheduleBlink(rnd(1400, 3000));
      else {
        wake();
        startLoops();
      }
    }
  }

  // ---- DOM event bridges --------------------------------------------------

  function onClick(e) {
    e.preventDefault();
    e.stopPropagation();
    tap();
  }

  function onKey(e) {
    if (!e.repeat && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      e.stopPropagation();
      tap();
    }
  }

  function collect() {
    const q = (sel) => root.querySelector(sel);
    rig = q(".rdc-rig");
    tailPar = q(".rdc-tailPar");
    tail = q(".rdc-tail");
    tailTip = q(".rdc-tailTip");
    bodyPar = q(".rdc-bodyPar");
    breath = q(".rdc-breath");
    tag = q(".rdc-tag");
    paw = q(".rdc-paw");
    headPar = q(".rdc-headPar");
    headSway = q(".rdc-headSway");
    earL = q(".rdc-earL");
    earR = q(".rdc-earR");
    eyesOpen = q(".rdc-eyesOpen");
    eyeL = q(".rdc-eyeL");
    eyeR = q(".rdc-eyeR");
    lookL = q(".rdc-lookL");
    lookR = q(".rdc-lookR");
    happyEl = q(".rdc-happy");
    heart = q(".rdc-heart");
    heartPop = q(".rdc-heartPop");
    extrasPar = q(".rdc-extrasPar");
    eyes = [
      [eyeL, 49],
      [eyeR, 79],
    ];
    spks = Array.from(root.querySelectorAll(".rdc-spk"));
    bursts = Array.from(root.querySelectorAll(".rdc-bs"));
  }

  // ---- Public API ---------------------------------------------------------

  function mount(container) {
    if (mounted || destroyed || !container || typeof document === "undefined") return;
    injectStyles();
    host = container;
    root = document.createElement("span");
    root.className = "rdc";
    root.setAttribute("role", "button");
    root.setAttribute("tabindex", "0");
    root.setAttribute("aria-label", "Date mascot cat. Tap to play.");
    root.dataset.mood = "idle";
    root.innerHTML = svgMarkup(prefix);
    container.appendChild(root);
    collect();
    mounted = true;
    tabVisible = !document.hidden;
    inView = true;
    activeNow = false;
    mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    reduced = wantReduced();
    if (mq) {
      if (mq.addEventListener) mq.addEventListener("change", onMotionChange);
      else if (mq.addListener) mq.addListener(onMotionChange);
    }
    if ("MutationObserver" in window) {
      mo = new MutationObserver(onMotionChange);
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-reduced-motion"],
      });
    }
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerup", onPtrEnd, { passive: true });
    window.addEventListener("pointercancel", onPtrEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVis);
    // Tilt: Android has no gate. iOS gates it behind requestPermission(); we
    // never prompt, so skip it there unless the app passes tilt: true.
    const DOE = window.DeviceOrientationEvent;
    const gated = typeof DOE?.requestPermission === "function";
    if (DOE && (!gated || options.tilt === true)) {
      window.addEventListener("deviceorientation", onTilt, { passive: true });
      tiltBound = true;
    }
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          inView = entry ? entry.isIntersecting : true;
          syncActive();
        },
        { threshold: 0.01 },
      );
      io.observe(root);
    }
    renderMood(baseMood === "happy" || transientHappy, reduced, true);
    syncActive();
  }

  function pounce() {
    if (destroyed || !mounted || reduced) return Promise.resolve();
    if (!activeNow) {
      pendingPounce = true;
      return Promise.resolve();
    }
    return doPounce();
  }

  function setMood(mood) {
    if (destroyed) return;
    baseMood = mood === "happy" ? "happy" : "idle";
    transientHappy = false;
    if (happyTimer) {
      window.clearTimeout(happyTimer);
      happyTimer = 0;
    }
    applyMood();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    mounted = false;
    activeNow = false;
    clearTimers();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (happyTimer) window.clearTimeout(happyTimer);
    if (resetTimer) window.clearTimeout(resetTimer);
    happyTimer = resetTimer = 0;
    io?.disconnect();
    io = null;
    mo?.disconnect();
    mo = null;
    if (mq) {
      if (mq.removeEventListener) mq.removeEventListener("change", onMotionChange);
      else if (mq.removeListener) mq.removeListener(onMotionChange);
    }
    mq = null;
    for (const a of [...anims]) a.cancel();
    anims.clear();
    keyed.clear();
    morphAnims.forEach((a) => a.cancel());
    morphAnims = [];
    if (root) {
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKey);
    }
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("pointerdown", onPointer);
    window.removeEventListener("pointerup", onPtrEnd);
    window.removeEventListener("pointercancel", onPtrEnd);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("blur", onLeave);
    document.removeEventListener("visibilitychange", onVis);
    if (tiltBound) window.removeEventListener("deviceorientation", onTilt);
    tiltBound = false;
    root?.remove();
    root = null;
    host = null;
    dotEl = null;
    pointer = null;
    eyes = [];
    spks = [];
    bursts = [];
  }

  return { mount, pounce, setMood, destroy };
}

export default createRizzDateCat;
