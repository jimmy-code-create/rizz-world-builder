/**
 * Swipe-to-reply is one gesture shared by DMs, groups and realm channels.
 *
 * It lives inside a vertical chat scroller, so it must own the touch stream:
 * delegated pointer events get cancelled by the browser the moment a diagonal
 * drag is mistaken for a scroll. These guards keep the native non-passive
 * `touchmove` path (which can call `preventDefault`) wired into every surface,
 * and keep each surface's reply state connected to its composer.
 *
 * Run: node tests/swipe-reply.test.mjs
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

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const swipe = read("../src/components/chat/SwipeToReply.tsx");
const row = read("../src/components/chat/MessageRow.tsx");
const dm = read("../src/routes/_app/dm.$userId.tsx");
const group = read("../src/routes/_app/g.$id.tsx");
const realm = read("../src/routes/_app/r.$slug.tsx");
const css = read("../src/styles.css");

await check("touch owns the drag through a non-passive native listener", () => {
  assert.match(
    swipe,
    /addEventListener\(\s*"touchmove",\s*onTouchMove,\s*\{\s*passive:\s*false\s*\}\s*\)/,
    "touchmove must be non-passive so it can stop the transcript scrolling",
  );
  assert.match(swipe, /horizontal && event\.cancelable[\s\S]*?event\.preventDefault\(\)/);
});

await check("pointer handlers stay for mouse/pen and ignore touch", () => {
  assert.match(swipe, /if \(event\.pointerType === "touch"\) return;/);
  assert.match(swipe, /setPointerCapture/);
  assert.match(swipe, /releasePointerCapture/);
});

await check("the gesture commits on a deliberate horizontal drag", () => {
  assert.match(swipe, /axisLock:\s*7/);
  assert.match(swipe, /axisLean:\s*1\.15/);
  assert.match(swipe, /threshold:\s*62/);
  // A vertical drag is a scroll; it can never become a reply later.
  assert.match(swipe, /state\.axis = "y";/);
  // Discord-style: reply is rightward only. A leftward drag stands down
  // before capturing the touch; the edge zone still belongs to swipe-back.
  assert.match(swipe, /if \(dx < 0\) \{\s*state\.axis = "y";\s*return false;/);
  assert.match(swipe, /edgeGuard: 22/);
});

await check("swipe ignores controls that own their own gestures", () => {
  assert.match(
    swipe,
    /a, button, input, textarea, select, \[data-interactive\], \[data-swipe-ignore\], \[contenteditable='true'\]/,
  );
});

await check("DM and group rows pass onSwipeReply into the shared row", () => {
  assert.match(
    row,
    /<SwipeableMessage\s+onReply=\{onSwipeReply \?\? \(\(\) => \{\}\)\}\s+disabled=\{!onSwipeReply\}/,
  );
  assert.match(dm, /onSwipeReply=\{[\s\S]*?setReplyTo\(\{/);
  assert.match(group, /onSwipeReply=\{[\s\S]*?setReplyTo\(\{/);
});

await check("realm rows use the same swipe component and set reply state", () => {
  assert.match(realm, /<SwipeableMessage[\s\S]*?onReply=\{\(\) => \{[\s\S]*?setReplyTo\(\{/);
  assert.match(realm, /disabled=\{!canReply\}/);
});

await check("every surface feeds the reply into its composer", () => {
  assert.match(dm, /reply=\{\s*editing[\s\S]*?replyTo[\s\S]*?Replying to/);
  assert.match(group, /reply=\{replyTo \? \{[\s\S]*?Replying to/);
  assert.match(realm, /reply=\{\s*replyTo\s*\?\s*\{[\s\S]*?Replying to/);
});

await check("a drag the app never saw end always springs home", () => {
  // Verified live: Escape mid-drag stranded a row at +98px with no way back.
  assert.match(swipe, /event\.key === "Escape"\) abort\(\)/);
  assert.match(swipe, /visibilitychange/);
  assert.match(swipe, /onBlur = \(\) => abort\(\)/);
});

await check("settle runs before the reply call, and a fast flick counts", () => {
  const settleIdx = swipe.indexOf("settle();\n    const flicked");
  const replyIdx = swipe.indexOf("onReplyRef.current()");
  assert.ok(settleIdx > 0 && replyIdx > settleIdx, "row must spring home before onReply runs");
  assert.match(swipe, /flickOffset > 28 && flickSpeed > 0.45/);
});

await check("the committed drag starts at zero, with no 7px jump", () => {
  assert.match(swipe, /dx - Math\.sign\(dx\) \* SWIPE_REPLY\.axisLock/);
});

await check("Escape in a DM never fights an active swipe drag", () => {
  assert.match(dm, /querySelector\('\[data-swipe-active="true"\]'\)/);
});

await check("armed rows lift clear of their neighbours", () => {
  assert.match(css, /\[data-swipe-armed="true"\][\s\S]*?z-index:\s*2/);
});

console.log(`\n${passed} checks passed.`);
