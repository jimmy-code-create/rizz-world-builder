/**
 * Effects shop — the ten-effect set.
 *
 * The shop has two shelves (avatar decorations and profile effects) and a thin
 * contract between the database catalogue and the drawings in code: a slug with
 * no art must never render. The old catalogue (chubby frames, web scenes, the
 * petal video and the ivory PNG) is wiped by
 * `20261215000000_ten_new_effects.sql` and replaced with exactly ten
 * code-drawn Discord-style effects. These guards keep that contract, keep the
 * art plate-free, and keep the buy/equip path on the server RPCs.
 *
 * Run: node tests/effects-shop.test.mjs
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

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

const wipeMigration = read("supabase/migrations/20261215000000_ten_new_effects.sql");
const registry = read("src/components/effects/registry.tsx");
const avatarFx = read("src/components/effects/AvatarEffects.tsx");
const profileFx = read("src/components/effects/ProfileEffects.tsx");
const css = read("src/components/effects/effects.css");
const shop = read("src/routes/_app/shop.tsx");
const effectsLib = read("src/lib/effects.ts");
const profilePage = read("src/routes/_app/u.$username.tsx");
const preview = read("src/components/ProfilePreview.tsx");
const header = read("src/components/profile/ProfileHeader.tsx");

const slugsIn = (text, pattern) =>
  [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].sort();

await check("the catalogue ships exactly ten effects on both shelves", async () => {
  assert.match(wipeMigration, /DELETE FROM public\.profile_effects;/);
  const avatarSlugs = slugsIn(wipeMigration, /'(fx-[a-z-]+)',\s*'[^']*',[\s\S]*?'avatar_decoration'/g);
  const profileSlugs = slugsIn(wipeMigration, /'(fx-[a-z-]+)',\s*'[^']*',[\s\S]*?'profile_effect'/g);
  assert.equal(avatarSlugs.length, 8, `eight avatar decorations, got ${avatarSlugs.length}`);
  assert.equal(profileSlugs.length, 2, `two profile effects, got ${profileSlugs.length}`);
});

await check("every seeded slug has art, and every drawn slug is seeded", async () => {
  const seeded = slugsIn(wipeMigration, /'(fx-[a-z-]+)',/g);
  const drawn = slugsIn(registry, /"(fx-[a-z-]+)":/g);
  assert.deepEqual(drawn, seeded);
});

await check("the old catalogue is gone from the art and the files", async () => {
  const retired = [
    "fx-chubby-cloud",
    "fx-chubby-paws",
    "fx-chubby-bloom",
    "fx-web-veil",
    "fx-web-slinger",
    "fx-orbit-ring",
    "fx-pixel-hearts",
    "fx-ember-flame",
    "fx-astro-stars",
    "fx-deep-ocean",
    "fx-sakura-bloom",
    "fx-neon-cyber",
    "fx-royal-gold",
    "fx-galaxy-nebula",
    "fx-ivory-filigree",
    "fx-petal-bloom",
    "fx-puppy-love",
  ];
  for (const slug of retired) {
    assert.ok(!registry.includes(slug), `${slug} must not be drawn`);
  }
  assert.ok(!existsSync(file("public/effects/fx-petal-bloom.webm")), "the petal clip is deleted");
  assert.ok(!existsSync(file("public/effects/fx-ivory-filigree.png")), "the ivory frame is deleted");
  assert.ok(!existsSync(file("public/effects/fx-petal-bloom-poster.png")), "the petal poster is deleted");
  assert.ok(!existsSync(file("src/components/effects/ChubbyDecoration.tsx")), "old avatar art file is deleted");
  assert.ok(!existsSync(file("src/components/effects/WebProfileEffect.tsx")), "old web art file is deleted");
});

await check("the new art is plate-free code-drawn SVG", async () => {
  assert.ok(!/<rect[^>]*fill="#0a0a0b"[^>]*width="140"/.test(avatarFx), "no opaque plate behind the avatar art");
  assert.match(avatarFx, /viewBox="0 0 140 140"/);
  assert.match(profileFx, /viewBox="0 0 320 240"/);
  assert.ok(!/\.webm|\.png|mixBlendMode/.test(registry), "no clips, bitmaps or blends in the registry");
  assert.ok(!/motion|framer/.test(registry), "no animation runtime in the registry");
});

await check("prices ride the wallet and the card column", async () => {
  assert.match(wipeMigration, /'fx-golden-hour'[\s\S]*?1800, 1800, 199/);
  assert.match(wipeMigration, /'fx-yeah-dude'[\s\S]*?1900, 1900, 199/);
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
  assert.match(wipeMigration, /rights_review[\s\S]*?false/);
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

await check("every new frame sits on top of the photo edge, never under it", async () => {
  assert.ok(
    header.includes('artKind(avatarDecoration) === "avatar-image" ? "z-0" : "z-[2]"'),
    "vector rings sit on top of the photo edge (no bitmap frames remain)",
  );
  assert.ok(
    !registry.includes("avatar-image"),
    "the new set has no cut-out bitmap kind",
  );
  assert.ok(
    shop.includes('className="relative z-[1] h-full w-full rounded-full object-cover"'),
    "the shop thumbnail layers the photo over the frame too",
  );
});

await check("the loops stop for reduced motion", async () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.fx2-static,\s*\.fx2-static \*\s*\{\s*animation: none !important;/);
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
  assert.match(css, /\.fx2-once,\s*\.fx2-once \*\s*\{\s*animation-iteration-count: 1/);
  assert.ok(profileFx.includes('once && "fx2-once"'), "the scene settles instead of looping");
  assert.ok(header.includes("once={effectOnce}"), "the header accepts the one-shot flag");
});

console.log(`\n${passed} checks passed.`);
