#!/usr/bin/env node
/**
 * Theme colour guard.
 *
 * Fails when product chrome introduces a raw colour instead of a semantic
 * token. Artwork, user content and the token definitions themselves are
 * explicitly allow-listed below.
 *
 * Run: node scripts/check-theme-colors.mjs
 */
import { readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "src");

const HEX = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F\w-])/g;
const ENCODED_HEX = /%23(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F\w-])/g;
const FUNCTION_COLOR =
  /\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lch|lab)\(\s*[0-9.+-]/g;
const TAILWIND_PALETTE =
  /\b(?:bg|text|border|ring|from|via|to|fill|stroke|divide|outline|decoration|placeholder|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)\b/g;

/** Files that are artwork, generated media, or user-authored colour choices. */
const ALLOWED_FILES = [
  ["src/styles.css", "token matrix + purchased profile effects"],
  ["src/styles/dm-chat.css", "conversation palette token definitions"],
  ["src/components/gifts/**", "gift and rocket artwork"],
  ["src/components/rizzy/**", "brand mascot artwork"],
  ["src/components/StoryComposer.tsx", "story canvas content and presets"],
  ["src/components/chatstory/**", "chat-story artwork"],
  ["src/components/chat/TypingMascot.tsx", "mascot artwork"],
  ["src/components/chat/ReactionBurst.tsx", "reaction particle artwork"],
  ["src/components/reactions/ReactionPills.tsx", "reaction colour content"],
  ["src/components/reactions/SuperReactionBurst.tsx", "super-reaction artwork"],
  ["src/components/story/**", "camera and face-effect artwork"],
  ["src/components/games/**", "game canvases"],
  ["src/components/draw-party/**", "drawing game canvas"],
  ["src/components/purify/**", "purchased profile effect"],
  ["src/components/effects/**", "purchased profile effects"],
  ["src/components/badges/**", "badge artwork"],
  ["src/components/profile/BannerGradientPicker.tsx", "banner colour content"],
  ["src/components/profile/VerifiedSeal.tsx", "verified seal artwork"],
  ["src/components/presence/StatusDot.tsx", "status glyph artwork"],
  ["src/components/live/DemoLiveStage.tsx", "demo live artwork"],
  ["src/components/live/demo-lives.ts", "demo live artwork"],
  ["src/components/date/date.css", "Rizz Date immersive dark surface palette"],
  ["src/components/date/rizz-pixel-cat.css", "pixel cat mascot artwork"],
  ["src/components/date/RizzPixelCat.tsx", "Ghibli cat artwork"],
  ["src/components/bounties/PostBountyDialog.tsx", "bounty heading colour picker"],
  ["src/components/forum/ForumSettingsSheet.tsx", "forum colour pickers"],
  ["src/components/chat/Embed.tsx", "Discord embed user content"],
  ["src/components/bots/EmbedBuilder.tsx", "embed colour picker"],
  ["src/features/cat-studio/**", "cat studio artwork"],
  ["src/features/create-avatar/**", "avatar artwork"],
  ["src/lib/banner.ts", "banner colour content"],
  ["src/lib/story-creator/**", "story template content"],
  ["src/lib/badge-share.ts", "badge artwork"],
  ["src/lib/badge-set.ts", "badge artwork"],
  ["src/lib/builtin-games.ts", "game artwork"],
  ["src/lib/gift-catalog.ts", "gift artwork"],
  ["src/lib/story-generation.ts", "story content"],
  ["src/lib/effects.ts", "purchased effect content"],
  ["src/lib/chat-wallpaper.ts", "user wallpaper content"],
  ["src/lib/chat-appearance.ts", "user name colour content"],
  ["src/lib/dm-inbox.ts", "per-chat theme colour content"],
  ["src/components/dm/SharedMediaSheet.tsx", "shared-media lightbox over artwork"],
  ["src/routes/_app/dm.$userId.tsx", "per-chat theme swatch picker"],
  ["src/lib/forum-content.ts", "moderator-chosen tag colours and luminance math"],
  ["src/lib/face-effects.ts", "makeup effect content"],
  ["src/lib/rizz-cats.ts", "cat artwork"],
  ["src/lib/purify.ts", "purchased effect content"],
  ["src/lib/official.ts", "official realm accent content"],
  ["src/lib/official-realms.ts", "official realm accent content"],
  ["src/lib/realms.ts", "realm accent content default"],
  ["src/lib/groups.ts", "group accent content default"],
  ["src/lib/groups.functions.ts", "group accent content default"],
  ["src/lib/bounties.ts", "bounty heading content default"],
  ["src/lib/prefs.ts", "user mention colour default"],
  ["src/lib/embeds.ts", "documented embed colour example"],
  ["src/routes/badge-preview.tsx", "badge artwork preview"],
  ["src/routes/_app/settings/preferences.tsx", "mention colour picker"],
  ["src/routes/_app/settings/profile.tsx", "profile accent picker"],
  ["src/routes/_app/realms.tsx", "realm accent picker"],
  ["src/routes/_app/groups.tsx", "group accent picker"],
  ["src/routes/_app/r.$slug_.settings.tsx", "realm role colour pickers"],
  ["src/routes/_app/r.$slug.tsx", "realm accent content"],
  ["src/routes/__root.tsx", "static bootstrap meta colour"],
];

/** Stylesheet selectors whose raw colours are artwork, not chrome. */
const CSS_ART_SELECTOR =
  /\.(?:fx-|np-|pfx|nightclub|nc-|cat-luxe|story-live|motion-emoji|rizz-claim|badge\b|bz-)/;

function globToRegExp(glob) {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${escaped}$`);
}

const allowed = ALLOWED_FILES.map(([glob, reason]) => ({
  match: globToRegExp(glob),
  reason,
}));

function allowedReason(path) {
  return allowed.find((entry) => entry.match.test(path))?.reason;
}

function stripJsComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\n]/g, " "),
  );
}

/**
 * styles.css is special: token declarations live here by design, and the
 * purchased-effect blocks are art. Everything else must be token-driven.
 */
function cssViolations(source, add) {
  const lines = stripCssComments(source).split("\n");
  let selector = "";
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const selectorStart = line.match(/^\s*([^{}]+?)\s*\{\s*$/);
    if (selectorStart) selector = selectorStart[1].trim().replace(/\s+/g, " ");
    if (line.includes("}")) selector = "";
    if (/^\s*--[\w-]+\s*:/.test(line)) continue;
    if (/mask-image\s*:/.test(line) || /-webkit-mask/.test(line)) continue;
    if (CSS_ART_SELECTOR.test(selector)) continue;
    for (const regex of [HEX, ENCODED_HEX, FUNCTION_COLOR]) {
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(line)) !== null) {
        add(index + 1, match[0], selector || "stylesheet");
      }
    }
    TAILWIND_PALETTE.lastIndex = 0;
    let tw;
    while ((tw = TAILWIND_PALETTE.exec(line)) !== null) {
      add(index + 1, tw[0], selector || "stylesheet");
    }
  }
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if ([".ts", ".tsx", ".css"].includes(extname(entry.name))) files.push(path);
  }
  return files;
}

const files = await walk(SRC);
const failures = [];
let hits = 0;
let allowedHits = 0;

for (const absolute of files) {
  const path = relative(ROOT, absolute).split("\\").join("/");
  const reason = allowedReason(path);
  const source = readFileSync(absolute, "utf8");
  if (reason) {
    const count = (
      stripCssComments(source).match(
        new RegExp(
          `${HEX.source}|${ENCODED_HEX.source}|${FUNCTION_COLOR.source}|${TAILWIND_PALETTE.source}`,
          "g",
        ),
      ) ?? []
    ).length;
    hits += count;
    allowedHits += count;
    continue;
  }

  if (path === "src/styles.css") {
    const before = hits;
    cssViolations(source, (line, value, selector) => {
      hits += 1;
      failures.push({ path, line, value, context: selector });
    });
    if (hits > before) continue;
    continue;
  }

  const lines = stripJsComments(source).split("\n");
  const rawLines = source.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    if (
      rawLines[index]?.includes("theme-allow") ||
      rawLines[index - 1]?.includes("theme-allow")
    ) {
      continue;
    }
    const line = lines[index];
    for (const regex of [HEX, ENCODED_HEX, FUNCTION_COLOR]) {
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(line)) !== null) {
        hits += 1;
        failures.push({ path, line: index + 1, value: match[0], context: line.trim() });
      }
    }
    TAILWIND_PALETTE.lastIndex = 0;
    let tw;
    while ((tw = TAILWIND_PALETTE.exec(line)) !== null) {
      hits += 1;
      failures.push({ path, line: index + 1, value: tw[0], context: line.trim() });
    }
  }
}

console.log(
  `Theme colour guard: ${hits} raw colour token(s) in ${files.length} scanned files (${allowedHits} allow-listed as art/content/tokens).`,
);

if (failures.length > 0) {
  console.error(`\n${failures.length} raw colour(s) outside the token layer:\n`);
  for (const failure of failures) {
    console.error(
      `  ${failure.path}:${failure.line}  ${failure.value}  [${failure.context}]`,
    );
  }
  console.error(
    "\nUse a semantic token (bg-background, text-muted-foreground, border-border, …) or add the file to the art/content allow-list with a reason.",
  );
  process.exit(1);
}

console.log("All product chrome colours resolve through semantic tokens.");
