/**
 * Rizz Date guards.
 *
 * The date surface is a full-screen bottom sheet like Live, but it lives on
 * pure AMOLED black with flat surfaces and no gradients. Matching is fast and
 * focused, the mascot is a hand-drawn night cat, and Version 2 adds a private
 * Rizz AI report plus live line suggestions with local fallbacks.
 *
 * Run: node tests/date-rizz.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`FAIL - ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

const page = read("routes/_app/date.tsx");
const room = read("components/date/DateRoom.tsx");
const lobby = read("components/date/DateLobby.tsx");
const report = read("components/date/DateReportCard.tsx");
const cat = read("components/date/RizzPixelCat.tsx");
const css = read("components/date/date.css");
const catCss = read("components/date/rizz-pixel-cat.css");
const analysis = read("lib/date-analysis.ts");
const api = read("routes/api.date-rizz.ts");
const voice = read("lib/use-date-voice-notes.ts");
const splash = read("components/date/DateSplash.tsx");
const onboarding = read("components/date/DateOnboarding.tsx");
const profileStats = read("components/date/DateProfileStats.tsx");
const backButton = read("components/date/DateBackButton.tsx");
const statsLib = read("lib/date-stats.ts");
const roulette = read("lib/date-roulette.ts");

await check("date opens as a full-screen bottom sheet like Live", () => {
  assert.match(page, /<SheetContent[\s\S]*?side="bottom"[\s\S]*?className="date-sheet"/);
  assert.match(page, /data-immersive="true"/);
  assert.match(css, /\[role="dialog"\]\[data-state\]\[data-side="bottom"\]\.date-sheet/);
  assert.match(css, /height: 100dvh !important/);
  assert.match(css, /border-radius: 0 !important/);
});

await check("date surface is pure AMOLED black, gradient only on the title", () => {
  assert.match(css, /--date-bg: #000000/);
  assert.match(css, /background: var\(--date-bg\)/);
  // User asked for an animated gradient RIZZ DATE title. That is the only
  // gradient allowed in Date; everything else stays flat.
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const gradients = noComments.match(/linear-gradient/g) || [];
  assert.equal(gradients.length, 1);
  assert.match(css, /\.date-gradient-title/);
  assert.match(css, /date-gradient-pan/);
  assert.doesNotMatch(catCss, /gradient/i);
  assert.doesNotMatch(css, /pixel-cat/);
});

await check("matching is a fast focused search, not a landing page", () => {
  assert.match(lobby, /date-search__pulse/);
  assert.match(lobby, /Scanning the queue/);
  assert.match(lobby, /Looking for a date/);
  assert.match(lobby, /Start matching/);
  assert.match(lobby, /Start chat/);
  assert.match(lobby, /from "lucide-react"/);
  assert.match(lobby, /date-setup-choices|date-simple__seg/);
  assert.match(lobby, /MoreVertical/);
  assert.match(lobby, /date-menu/);
  assert.match(lobby, /date-particles|ParticleField/);
  assert.match(lobby, /date-gradient-title/);
  assert.doesNotMatch(lobby, /CREW|CrewShape/);
  assert.doesNotMatch(lobby, /date-crew|SpaceScene/);
  assert.doesNotMatch(css, /date-crew/);
  assert.match(lobby, /Random date/);
  assert.match(lobby, /date-search__profile-mini/);
  assert.match(lobby, /online now/);
});

await check("splash waves the title, skips on tap, and always opens Date first", () => {
  assert.match(splash, /date-splash__letter/);
  assert.match(splash, /Venus/);
  assert.match(splash, /Mars/);
  assert.match(splash, /prefers-reduced-motion/);
  assert.match(splash, /Tap to skip/);
  assert.match(page, /DateSplash/);
  assert.match(page, /useState<boolean>\(true\)/, "the splash is the first screen for every user");
  assert.doesNotMatch(page, /initialIntro\.completed && initialIntro\.adultOk\),\s*\n\s*\);/, "returning users no longer skip it");
});

await check("profile and stats come from real finished dates", () => {
  assert.match(profileStats, /Rizz stats|Dates done/);
  assert.match(profileStats, /tabular/);
  assert.match(statsLib, /recordDateStat/);
  assert.match(statsLib, /myAvgReplySec/);
  assert.match(room, /recordDateStat/);
  assert.match(lobby, /DateProfileStats/);
  assert.match(profileStats, /challenge/);
});

await check("back button is a bare chevron with no visible container", () => {
  assert.match(backButton, /ChevronLeft/);
  assert.match(backButton, /strokeWidth=\{1.75\}/);
  assert.match(css, /\.date-back-btn \{/);
  assert.match(css, /\.date-back-btn:active \{ transform: scale\(\.94\)/);
  // No box: no border/background on the resting back button.
  assert.doesNotMatch(css, /\.date-back-btn \{[^}]*border:\s*1px[^}]*\}/);
  assert.doesNotMatch(css, /\.date-back-btn \{[^}]*background:\s*rgba[^}]*\}/);
});

await check("room extras are synced and chemistry-reactive", () => {
  assert.match(room, /date-game-pick/);
  assert.match(room, /date-extend/);
  assert.match(room, /ChemistryBar/);
  assert.match(room, /blind/);
  assert.match(room, /date-waveform/);
});

await check("intro asks gender then age and blocks under 18", () => {
  assert.match(onboarding, /What's your gender/);
  assert.match(onboarding, /How old are you/);
  assert.match(onboarding, /Venus/);
  assert.match(onboarding, /Mars/);
  assert.match(onboarding, /18\+ only/);
  assert.match(onboarding, /date-gender-card/);
  assert.match(onboarding, /date-age-range/);
  assert.match(onboarding, /Who can see this/);
  assert.match(onboarding, /Self-describe/);
  assert.match(onboarding, /use my location/i);
  assert.match(onboarding, /Pick 3 to 5/);
  assert.match(roulette, /publicDateProfile/);
});

await check("the mascot is a Ghibli night cat, not pixel art", () => {
  assert.match(cat, /className=\{cn\("rizz-cat"/);
  assert.match(cat, /gc-float/);
  assert.match(cat, /gc-mote/);
  assert.match(cat, /gc-chest/);
  assert.doesNotMatch(cat, /className="pixel-cat"/);
  assert.doesNotMatch(css, /\.pixel-cat/);
});

await check("the date report is wired to Rizz AI with a local fallback", () => {
  assert.match(room, /DateReportCard/);
  assert.match(room, /fetchDateReport/);
  assert.match(room, /buildLocalDateReport/);
  assert.match(room, /reportLoading/);
  assert.match(report, /date-report__ring-fill/);
  assert.match(report, /Rizz AI read/);
  assert.match(report, /Local read/);
  assert.match(report, /does not store the transcript/);
});

await check("Rizz AI lines and optional voice notes live in the room", () => {
  assert.match(room, /fetchSmartDateLines/);
  assert.match(room, /Ask Rizz AI for a line/);
  assert.match(room, /useDateVoiceNotes/);
  assert.match(room, /date-voice-pill/);
  assert.match(room, /Voice notes are not supported/);
  assert.match(voice, /SpeechRecognition/);
  assert.match(voice, /notes/);
});

await check("the AI route has report and lines modes plus a key guard", () => {
  assert.match(api, /createFileRoute\("\/api\/date-rizz"\)/);
  assert.match(api, /mode === "report"/);
  assert.match(api, /handleLines/);
  assert.match(api, /mode !== "report" && mode !== "lines"/);
  assert.match(api, /GROQ_API_KEY/);
  assert.match(api, /Cache-Control/);
  assert.match(api, /RATE_LIMIT/);
});

await check("the report and lines always fall back locally", () => {
  assert.match(analysis, /buildLocalDateReport/);
  assert.match(analysis, /fetchDateReport/);
  assert.match(analysis, /fetchSmartDateLines/);
  assert.match(analysis, /source: "local"/);
  assert.match(analysis, /DATE_AI_ENDPOINT = "\/api\/date-rizz"/);
});

console.log(`\n${passed} checks passed${process.exitCode ? " (with failures)" : ""}.`);
