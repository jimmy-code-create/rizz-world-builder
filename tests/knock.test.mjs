/**
 * Presence heartbeat guards, plus the removal of the knock/request-to-chat UI.
 *
 * The data layer (heartbeat, last-seen verdicts, the knocks table) stays,
 * because presence still reads from it. The request-to-chat surfaces are
 * gone on purpose: no doorbell popup in the shell, no Requests shelf in the
 * inbox, no Request button on profiles, no knock strip/cards in a thread and
 * no knock from the offline call prompt. These guards lock both halves.
 *
 * Run: node tests/knock.test.mjs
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

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const lib = read("src/lib/knock.ts");
const migration = read("supabase/migrations/20261106000000_knock_knock.sql");
const dmRoute = read("src/routes/_app/dm.$userId.tsx");
const shell = read("src/components/AppShell.tsx");
const preview = read("src/components/ProfilePreview.tsx");
const profilePage = read("src/routes/_app/u.$username.tsx");
const dmsRoute = read("src/routes/_app/dms.tsx");

await check("an open tab is measurable apart from a closed one", async () => {
  // The heartbeat is the only thing that can tell "app open but away" from
  // "app closed an hour ago"; without it a knock would be guesswork.
  assert.match(migration, /FUNCTION public\.ping_presence\(\)[\s\S]*last_seen_at = v_at/);
  assert.ok(lib.includes("usePresenceHeartbeat"), "the client runs the heartbeat");
  assert.ok(shell.includes("usePresenceHeartbeat(!!user?.id)"), "and runs it app-wide");
  assert.match(lib, /PRESENCE_PING_MS = 30_000/);
});

await check("a closed app reads offline within the TTL", async () => {
  const presence = read("src/lib/presence.ts");
  assert.ok(presence.includes("OFFLINE_AFTER_MS = 90_000"), "the heartbeat has a TTL");
  assert.ok(presence.includes("export function livePresenceOf"), "stale rows read offline");
  assert.ok(
    presence.includes("now - seen > OFFLINE_AFTER_MS"),
    "the saved status never outlives the heartbeat",
  );
  assert.ok(presence.includes("usePresenceClock"), "one shared clock rolls the TTL over");
  // Hidden tabs and pagehide stop pinging so the row can drop off.
  assert.ok(lib.includes('document.visibilityState === "visible"'), "ping while visible only");
  assert.ok(lib.includes('"pagehide"'), "pagehide stops the heartbeat");
  assert.ok(lib.includes("stop();"), "hiding the tab clears the timer");
  // DND is the user's own choice and survives a reload.
  assert.ok(presence.includes("if (row?.manual) return;"), "a manual status is not overwritten");
});

await check("the verdict reads last_seen honestly", async () => {
  assert.ok(
    lib.includes("now - lastSeen <= LIVE_WINDOW_MS"),
    "a stale last_seen must not read as live",
  );
  assert.ok(lib.includes('label: "Offline"'));
  assert.ok(lib.includes('label: "Online"'));
  assert.ok(lib.includes('label: "Idle"'));
  assert.ok(lib.includes("Last seen ${relativeLastSeen(row.last_seen_at, now)}"));
  assert.ok(
    lib.includes('detail: "App open, away for a moment"'),
    "idle with the tab open is 'idle', not offline",
  );
});

await check("a knock survives a closed tab", async () => {
  assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS public.knocks"));
  assert.ok(migration.includes("FUNCTION public.send_knock("));
  assert.match(migration, /DOORBELL_WINDOW_MS|interval '12 hours'|created_at/);
  assert.ok(
    lib.includes("DOORBELL_WINDOW_MS"),
    "the doorbell looks back far enough to catch a knock sent overnight",
  );
  // The request-to-chat popup is gone: nothing mounts a doorbell anywhere.
  assert.ok(!shell.includes("<KnockDoorbell"), "no doorbell popup in the shell");
  assert.ok(!dmsRoute.includes("useDoorbell"), "the inbox has no request shelf");
});

await check("knocks no longer render inside the conversation", async () => {
  assert.ok(!dmRoute.includes("useKnockThread"), "no knock timeline in the thread");
  assert.ok(!dmRoute.includes("knockTimeline"), "no knock cards between messages");
  assert.ok(!dmRoute.includes("markKnocksSeen"), "reading a thread marks nothing");
  assert.ok(!dmRoute.includes("KnockThreadCard"), "no request cards in the transcript");
});

await check("the request-to-chat answers are no longer offered anywhere", async () => {
  // The response RPC stays in the data layer for old rows; no surface offers it.
  assert.ok(migration.includes("FUNCTION public.respond_knock("));
  assert.ok(!dmRoute.includes("Accept request"), "the thread offers no accept");
  assert.ok(!shell.includes("KnockDoorbell"), "no popup offers come_in/later/busy");
  assert.ok(!dmsRoute.includes("Requests"), "the inbox has no requests screen");
});

await check("one knock per door, not a mash button", async () => {
  assert.match(migration, /created_at > now\(\) - interval '30 seconds'/);
  assert.ok(migration.includes("public.blocks"), "blocked connections can't knock");
  assert.ok(migration.includes("knocks_note_length"), "a note rides along, capped");
  assert.ok(lib.includes("RAISE|friendlyKnockError") || lib.includes("friendlyKnockError"));
});

await check("no request controls sit wherever a name does", async () => {
  assert.ok(
    dmRoute.includes("chat-header chat-header--dm"),
    "the DM header uses its own single-row layout",
  );
  assert.ok(!dmRoute.includes("DmKnockStrip"), "no knock strip under the header");
  assert.ok(!dmRoute.includes("sendKnock"), "the thread cannot send a request");
  assert.ok(!dmRoute.includes("<KnockButton"), "the header mounts no check-in pill");
  assert.ok(!dmRoute.includes("chat-header__call-group"), "the joined call and video pill is gone");
  assert.ok(dmRoute.includes('aria-label="Voice call"'), "voice is one uniform icon button");
  assert.ok(dmRoute.includes('aria-label="Video call"'), "video is one uniform icon button");
  assert.ok(dmRoute.includes('aria-label="More options"'), "more closes the row");
  assert.ok(dmRoute.includes("<Video"), "a video-call icon is visible");
  assert.ok(!preview.includes("<KnockButton"), "the profile card has no request button");
  assert.ok(!profilePage.includes("<KnockButton"), "and neither does the full profile");
  // One computed presence state drives the dot, the subline and the strip.
  assert.ok(dmRoute.includes("doorState"), "presence is derived once");
  assert.match(dmRoute, /peerStatus === "dnd"/, "dnd is one of the live states");
  assert.ok(dmRoute.includes("<PresenceWord"), "the header shows the status word, not just a dot");
  assert.ok(dmRoute.includes("livePresenceOf"), "the header reads the heartbeat-aware status");
  assert.match(dmRoute, /peerTyping \?[\s\S]{0,160}chat-header__typing/, "typing wins the subline");
  assert.match(dmRoute, /relativeLastSeen/, "then relative last seen when privacy allows");
});

await check("no knock sound is played anywhere", async () => {
  const sound = read("src/lib/notification-sound.ts");
  assert.ok(sound.includes("export function playKnockSound"));
  assert.ok(!shell.includes("playKnockSound"), "the shell never rings for a knock");
  assert.ok(!dmRoute.includes("playKnockSound"), "the thread never rings for a knock");
  assert.ok(
    sound.includes("shouldStayQuiet()"),
    "the door stays quiet under Do not disturb, like every other sound",
  );
});

console.log(`\n${passed} checks passed.`);
