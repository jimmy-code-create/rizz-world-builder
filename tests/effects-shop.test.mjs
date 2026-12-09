/**
 * Effects shop.
 *
 * The shop has two shelves (avatar decorations and profile effects) and a thin
 * contract between the database catalogue and the drawings in code: a slug with
 * no art must never render. These guards keep that contract, keep the bitmap
 * pieces transparent, keep the clip screened instead of plated, and keep the
 * buy/equip path on the server RPCs instead of direct table writes.
 *
 * Run: node tests/effects-shop.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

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
const file = (path) => new URL(`../${path}`, import.meta.url);

const baseMigration = read("supabase/migrations/20261104000000_effects_shop_v3.sql");
const mediaMigration = read("supabase/migrations/20261105000000_effects_shop_media.sql");
const retireMigration = read("supabase/migrations/20261109000000_retire_web_slinger.sql");
const moreMigration = read("supabase/migrations/20261209010000_more_avatar_effects.sql");
const catalogueSql = `${baseMigration}\n${mediaMigration}\n${moreMigration}`;
const registry = read("src/components/effects/registry.tsx");
const chubby = read("src/components/effects/ChubbyDecoration.tsx");
const web = read("src/components/effects/WebProfileEffect.tsx");
const css = read("src/components/effects/effects.css");
const shop = read("src/routes/_app/shop.tsx");
const effectsLib = read("src/lib/effects.ts");
const profilePage = read("src/routes/_app/u.$username.tsx");
const preview = read("src/components/ProfilePreview.tsx");
const header = read("src/components/profile/ProfileHeader.tsx");

const slugsIn = (text, pattern) =>
  [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].sort();

await check("the catalogue ships both shelves", async () => {
  assert.match(catalogueSql, /'avatar_decoration'/);
  assert.match(catalogueSql, /'profile_effect'/);
  const avatarSlugs = slugsIn(catalogueSql, /'(fx-chubby-[a-z]+|fx-ivory-[a-z]+)'/g);
  const profileSlugs = slugsIn(catalogueSql, /'(fx-web-[a-z-]+|fx-petal-[a-z]+)'/g);
  assert.ok(avatarSlugs.length >= 3, "at least three avatar decorations");
  assert.ok(profileSlugs.length >= 2, "at least two profile effects");
});

await check("every seeded slug has art, and every drawn slug is seeded", async () => {
  const retired = slugsIn(retireMigration, /'(fx-[a-z-]+)'/g);
  const seeded = slugsIn(catalogueSql, /'(fx-[a-z-]+)'/g).filter((slug) => !retired.includes(slug));
  const drawn = slugsIn(registry, /"(fx-[a-z-]+)":/g);
  assert.deepEqual(drawn, seeded);
});

await check("the Web Slinger is retired from both the art and the catalogue", async () => {
  assert.ok(!registry.includes("fx-web-slinger"), "the registry draws no spider scene");
  assert.match(
    retireMigration,
    /DELETE FROM public\.profile_effects\s+WHERE slug = 'fx-web-slinger'/,
    "the catalogue row is deleted, so ownership cascades away",
  );
});

await check("the drawn frame is a transparent cutout, not a plate", async () => {
  assert.ok(!chubby.includes("<rect"), "the vector frame must not paint a box");
  assert.ok(!web.includes("<rect"), "the silk scene must not paint a box");

  const png = readFileSync(file("public/effects/fx-ivory-filigree.png"));
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png[25], 6, "PNG colour type 6 = RGBA (real alpha, no white plate)");
  assert.ok(png.length > 60_000, "the frame carries enough resolution to scale");
});

await check("the profile clip carries real alpha instead of a blend and opacity", async () => {
  assert.match(registry, /kind: "profile-video"/);
  assert.ok(!registry.includes("mixBlendMode"), "no screen blend is needed once the plate is gone");
  assert.ok(!/opacity\s*:/.test(registry), "the wash is not dimmed any more");
  assert.match(registry, /fx-petal-bloom\.webm/);
  assert.match(registry, /loop=\{!once\}/, "the profile plays it once; cards stay still");
  for (const attr of ["autoPlay", "muted", "playsInline", "poster=", "disablePictureInPicture"]) {
    assert.ok(registry.includes(attr), `the video must keep ${attr}`);
  }
  assert.ok(
    registry.includes("if (!animated)") && registry.includes("art.poster"),
    "reduced motion and shop cards fall back to the poster",
  );

  const webm = readFileSync(file("public/effects/fx-petal-bloom.webm"));
  assert.equal(webm.toString("hex", 0, 4), "1a45dfa3", "EBML magic = WebM container");
  assert.ok(webm.length > 200_000 && webm.length < 1_600_000, `clip is ${webm.length} bytes`);

  const poster = readFileSync(file("public/effects/fx-petal-bloom-poster.png"));
  assert.equal(poster.toString("ascii", 1, 4), "PNG");
  assert.equal(poster[25], 6, "PNG colour type 6 = RGBA, so the still has no background");
});

await check("both premium pieces cost 2,099 Paws or $1.99", async () => {
  assert.match(mediaMigration, /'fx-petal-bloom'[\s\S]*?2099, 2099, 199/);
  assert.match(mediaMigration, /'fx-ivory-filigree'[\s\S]*?2099, 2099, 199/);
  assert.ok(effectsLib.includes("price_cents"));
  assert.ok(effectsLib.includes("formatCardPrice"));
  assert.ok(shop.includes("formatCardPrice(effect.price_cents)"), "the card shows the money price");
  assert.ok(
    shop.includes("formatCardPrice(staged.price_cents)"),
    "the sheet shows the money price",
  );
});

await check("the scene sits over the banner but under the identity row", async () => {
  const effectAt = header.indexOf("profileEffect && !isPageProfileEffect(profileEffect)");
  const identityAt = header.indexOf('className="relative z-30" style={{ paddingInline');
  assert.ok(effectAt > 0, "ProfileHeader renders inline effects");
  assert.ok(identityAt > effectAt, "the effect paints before the name/avatar block");
  assert.ok(
    header.includes('compact ? "calc(100cqw / 4)" : "calc(100cqw / 3)"'),
    "the scene is anchored to the banner box, including the compact 4:1 variant",
  );
});

await check("full-profile effects stop on the same line as the gradient", async () => {
  assert.ok(profilePage.includes("isPageProfileEffect(wornProfileEffect)"));
  // The hero clip wraps the header, stats, bio and the tab rule; the wash and
  // the tab bar end together, so nothing paints over the feed below.
  assert.ok(profilePage.includes('className="relative overflow-hidden"'), "the hero is a clip");
  const hero = profilePage.slice(profilePage.indexOf('<div className="relative overflow-hidden"'));
  const heroEnd = hero.indexOf('<TabsContent value="main"');
  assert.ok(hero.indexOf("{pageEffect && (") > 0, "the wash renders inside the clip");
  assert.ok(hero.indexOf("{pageEffect && (") < heroEnd, "and before the tab content starts");
  assert.ok(profilePage.includes("effectOnce"), "the profile plays its entrance once");
  assert.ok(
    shop.includes("isPageProfileEffect(effect.slug)"),
    "the shop preview shows the wash too",
  );
});

await check("buying, wearing and removing go through the server RPCs", async () => {
  assert.match(effectsLib, /rpc\("purchase_profile_effect"/);
  assert.match(effectsLib, /rpc\("equip_profile_effect"/);
  assert.match(effectsLib, /rpc\("unequip_profile_effect"/);
  assert.ok(
    !/from\("user_profile_effects"\)\s*\.\s*(insert|update|upsert|delete)/.test(effectsLib),
    "the client never writes ownership directly",
  );
  assert.match(catalogueSql, /rights_review[\s\S]*?false/);
});

await check("the shop sells both categories from live cards", async () => {
  assert.ok(shop.includes("EFFECT_CATEGORIES.map"), "both shelves render");
  assert.ok(shop.includes("hasEffectArt(effect.slug)"), "art-less rows are skipped");
  assert.ok(shop.includes("AvatarDecorationArt") && shop.includes("ProfileEffectArt"));
  assert.ok(shop.includes("purchaseEffect") && shop.includes("equipEffect"));
});

await check("the preview wears the effect on a real profile header", async () => {
  assert.ok(shop.includes("<ProfileHeader"), "the preview reuses the profile header");
  assert.ok(shop.includes("avatarDecoration={isAvatar ? effect.slug : wornAvatarSlug}"));
  assert.ok(shop.includes("profileEffect={isAvatar ? wornProfileSlug : effect.slug}"));
  assert.ok(shop.includes("Dialog"), "the preview opens as a dialog");
});

await check("worn cosmetics show to everyone opening a profile", async () => {
  assert.ok(profilePage.includes("useWornEffects(profile?.id)"));
  assert.ok(profilePage.includes("avatarDecoration={wornEffects.data?.avatar_decoration?.slug"));
  assert.ok(preview.includes("useWornEffects(p?.id)"));
});

await check("the ivory frame stays behind the photo and never covers it", async () => {
  assert.ok(
    header.includes('artKind(avatarDecoration) === "avatar-image" ? "z-0" : "z-[2]"'),
    "a cut-out frame is drawn behind the avatar, so the photo masks its inner edge",
  );
  assert.ok(
    shop.includes('className="relative z-[1] h-full w-full rounded-full object-cover"'),
    "the shop thumbnail layers the photo over the frame too",
  );
  // Tailwind v4 centres with the `translate` property; the breathing loop may
  // only scale, or the two would stack and push the frame off the avatar.
  assert.ok(
    !/transform: translate\(-50%/.test(css),
    "the loop must not repeat the centring translate",
  );
});

await check("the keyed clip stays inside the mobile budget", async () => {
  const webm = statSync(file("public/effects/fx-petal-bloom.webm")).size;
  assert.ok(webm < 1_600_000, `clip is ${webm} bytes — the alpha pass must not double it`);
  assert.ok(!readFileSync(file("public/effects/fx-petal-bloom.webm")).includes("soun"), "no audio");
});

await check("the loops stop for reduced motion", async () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.fx-static,\s*\.fx-static \*\s*\{\s*animation: none !important;/);
  assert.match(header, /animated=\{!user\.reducedMotion\}/);
});

await check("the small profile cards wear the same effects", async () => {
  assert.ok(
    preview.includes("isPageProfileEffect(wornEffects.data?.profile_effect?.slug)"),
    "the feed preview shows the full-profile decoration too",
  );
  const profileCardSource = read("src/components/profile/ProfileCard.tsx");
  assert.ok(
    profileCardSource.includes("useWornEffects(userId)"),
    "the compact card asks for cosmetics",
  );
  assert.ok(profileCardSource.includes("avatarDecoration={worn.data?.avatar_decoration?.slug"));
  assert.ok(profileCardSource.includes("profileEffect={worn.data?.profile_effect?.slug"));
});

await check("the scene plays once per open", async () => {
  assert.match(css, /\.fx-once,\s*\n?\.fx-once \*\s*\{\s*animation-iteration-count: 1/);
  assert.ok(web.includes('once && "fx-once"'), "the silk settles instead of looping");
  assert.ok(header.includes("once={effectOnce}"), "the header accepts the one-shot flag");
});

console.log(`\n${passed} checks passed.`);
