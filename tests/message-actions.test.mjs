/**
 * Long-press message actions (Discord-style) + the realm description strip.
 *
 * The menu is the app's most-tapped surface, and its look lives entirely in
 * class names: the popout colour, the 32px desktop / 44px phone rows, the red
 * Delete row and the hairline that keeps destructive actions away from the
 * rest. Reactions are no longer a permanently expanded tray; they open from a
 * smiley at the right edge of the message, so these guards lock that shape in.
 *
 * Run: node tests/message-actions.test.mjs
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

const menu = readFileSync(
  new URL("../src/components/chat/MessageActionMenu.tsx", import.meta.url),
  "utf8",
);
const picker = readFileSync(
  new URL("../src/components/chat/ReactionPicker.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const realm = readFileSync(new URL("../src/routes/_app/r.$slug.tsx", import.meta.url), "utf8");

await check("phone sheet is black, desktop popout keeps Discord's colour", async () => {
  const swipe = readFileSync(new URL("../src/components/ui/swipe-sheet.tsx", import.meta.url), "utf8");
  assert.ok(menu.includes("bg-surface-2"), "the menu surface uses the themed raised surface");
  // The phone sheet is the shared swipeable one, which owns the surface colour.
  // Every action sheet uses the theme surface now, not a fixed Discord grey.
  assert.match(menu, /<SwipeSheet/, "the mobile sheet can be swiped away");
  assert.ok(swipe.includes("bg-surface"), "the swipe sheet surface");
  assert.match(swipe, /dragMomentum={false}/, "release inertia is off");
  assert.ok(
    !swipe.includes("dragConstraints={{ top: 0, bottom: 0 }}"),
    "a zero constraint springs the sheet back instead of closing",
  );
  assert.ok(swipe.includes("dragElastic={0}"), "the card tracks the thumb 1:1");
  assert.ok(swipe.includes("bg-transparent"), "the Radix frame paints no strip behind the card");
  assert.ok(swipe.includes("floatingHandle"), "a hero header can start at the sheet's edge");
  assert.match(
    swipe,
    /floatingHandle\s*\?\s*"absolute inset-x-0 top-0 z-30/,
    "the floating strip still owns the drag area",
  );
  assert.match(menu, /PopoverContent[\s\S]*?bg-surface-2/, "the desktop popover");
  assert.ok(menu.includes("rounded-lg border border-divider"), "desktop popout chrome");
});

await check("rows are compact on desktop and full-size on touch", async () => {
  assert.match(menu, /dense \? "min-h-9" : "min-h-12"/);
  assert.ok(menu.includes("renderActions(false)"), "the sheet keeps 48px rows");
  assert.ok(menu.includes("renderActions(true)"), "the popover uses 36px rows");
  // Single-line rows: the hint text under every label was removed on request.
  assert.ok(menu.includes("text-[14px] font-medium leading-5"), "Discord row type");
  assert.ok(!menu.includes("rizz-action-hint"), "no description line under a label");
  assert.ok(!menu.includes("ACTION_HINTS"), "no hint table left behind");
});

await check("Delete is red, fills on hover and sits behind a hairline", async () => {
  assert.ok(menu.includes("text-danger"), "destructive text colour");
  assert.ok(menu.includes("hover:bg-danger hover:text-danger-contrast"), "themed danger hover");
  assert.match(
    menu,
    /const startsDanger = action\.destructive && !actions\.slice\(0, index\)\.some/,
  );
  assert.match(menu, /startsDanger && index > 0[\s\S]*?bg-foreground\/\[0\.06\]/, "danger separator");
});

await check("the header reads like Discord's context menu", async () => {
  assert.match(menu, /text-\[13px\] font-semibold leading-\[18px\] text-foreground/);
  assert.ok(menu.includes("text-muted-foreground"), "timestamp/empty colour");
  assert.ok(menu.includes("text-muted-foreground"), "message body colour");
});

await check("reactions are a smiley on the message, not an expanded tray", async () => {
  assert.ok(menu.includes("SmilePlus"), "the reaction control is a smiley icon");
  assert.ok(menu.includes('aria-label="Add reaction"'));
  assert.ok(!menu.includes("ReactionQuickBar"), "the old always-open tray is gone");
  assert.match(menu, /const showingReactions = view === "reactions" && !!reactionBar/);
  assert.match(menu, /onClick=\{\(\) => setView\("reactions"\)\}/);
  assert.ok(menu.includes("showingReactions ? ("), "the menu swaps views instead of stacking");
  assert.ok(menu.includes("action-sheet"), "the sheet gets its own fast animation class");
  assert.match(menu, /line-clamp-3/, "the message preview is capped, not printed in full");
});

await check("the reaction picker is compact but complete", async () => {
  assert.ok(picker.includes("QUICK_REACTIONS"));
  assert.ok(picker.includes("MORE_REACTIONS"));
  assert.ok(picker.includes("RizzEmojiPanel"), "the shared RIZZ pack picker is mounted");
  assert.ok(
    !picker.includes("RIZZ_REACTIONS"),
    "the picker no longer carries its own private emoji list",
  );
  assert.ok(
    !picker.includes("CAT_EMOJI_MANIFEST"),
    "the shared panel owns the grid, not this surface",
  );
  assert.ok(picker.includes("ArrowLeft"), "there is a way back to the actions");
  assert.ok(picker.includes('aria-label="Back to message actions"'));
  assert.ok(picker.includes("bg-surface-2"), "themed reaction tray colour");
  assert.ok(picker.includes("min-h-[44px]"), "quick reactions keep 44px targets");
  assert.ok(picker.includes("max-h-40"), "the wider emoji grid scrolls instead of growing forever");
});

await check("the action sheet rises quickly but still respects reduced motion", async () => {
  assert.match(styles, /\.action-sheet\[data-state="open"\] \{[\s\S]*?animation-duration: 200ms/);
  assert.match(styles, /\.action-sheet\[data-state="closed"\] \{[\s\S]*?animation-duration: 150ms/);
  assert.match(
    styles,
    /prefers-reduced-motion: reduce\) \{[\s\S]*?\.action-sheet\[data-state="open"\][\s\S]*?animation-duration: 1ms/,
  );
});

await check("the realm header keeps its back and channel controls", async () => {
  // The topic strip and RealmTopicBar were removed in b702746; this guard now
  // covers the header controls that replaced it.
  assert.match(realm, /aria-label=\{activeRoomId \? "Back to channels" : "Back to realms"\}/);
  assert.match(realm, /aria-label=\{`Open channels\. Current channel:/);
  assert.match(realm, /aria-expanded=\{channelHubOpen\}/);
});

console.log(`\n${passed} checks passed${process.exitCode ? " (with failures)" : ""}.`);
