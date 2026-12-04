# Theme system audit — Phase 0

Date: 2026-12-04 · Branch: `theme-system` · Base: `main`

This audit was written before changing any code. Counts are occurrences of colour
literals or palette utility classes in a file, not unique colours. Semantic
classes (`bg-background`, `text-foreground`, …) are not counted.

## 1. How appearance works today

| Concern | Current implementation | Where |
| --- | --- | --- |
| Presets | `nightclub`, `midnight`, `sunset`, `cyber`, `mono`, `pastel` | `src/lib/theme.ts` |
| Modes | `dark`, `light`, `amoled`, `auto` (auto resolves once from `prefers-color-scheme`) | `src/lib/theme.ts` |
| Density | `comfy`, `compact` | `src/lib/theme.ts` |
| Reduced motion | boolean | `src/lib/theme.ts` |
| Mutation | `applyTheme()` writes `data-theme`, `data-mode`, `data-density`, `data-reduced-motion` on `<html>` | `src/lib/theme.ts` |
| CSS | `data-theme` preset blocks + `data-mode` light/amoled blocks at the top of `src/styles.css` | `src/styles.css` |
| Client storage | `profiles.theme_preset/mode/ui_density/reduced_motion` + `localStorage` keys `rizz.theme`, `rizz.mode`, `rizz.density`, `rizz.reduced` | `ThemeProvider.tsx`, `settings/appearance.tsx` |
| Server storage | Plain `text` columns on `public.profiles`, defaults `nightclub/dark/comfy/false`; no check constraint | migration `20260519011349_373cb1f6…sql` |
| Pre-paint | **None.** Theme is applied by a React effect after hydration. First paint uses the SSR default dark tokens, so light/AMOLED/Clean users get a flash. | `src/routes/__root.tsx` |
| `theme-color` | Hard-coded `#0a0a0b` in root meta. Manifest hard-codes `#0a0a0b`. | `__root.tsx`, `public/manifest.webmanifest` |
| `color-scheme` | Hard-coded `dark` on `html`; only `[data-mode="light"]` overrides it. | `src/styles.css` |
| Settings selection | Theme cards use an outline; Mode/Density use a filled `bg-primary` block. | `settings/appearance.tsx` |
| Empty block | A `min-h-[1rem]` live-region row sits at the top of the Appearance card; it only shows “Saved”. | `settings/appearance.tsx` |
| Mono overlap | `mono` already exists but is not a real black/white system: it only swaps the dark accent, has no light/AMOLED variant, and still inherits lime-era shadows/surfaces. It is effectively an unused preset. | `styles.css`, `lib/theme.ts` |

### Problems found

1. No blocking pre-paint script → guaranteed theme flash and a hydration-sensitive
   first frame.
2. `data-mode` resolves `auto` only at mount. A device appearance change while the
   app is open does not re-apply.
3. Only the six dark preset blocks exist. `[data-mode="light"]` overwrites every
   preset with the same paper palette; Midnight/Sunset/Cyber/Pastel have no real
   light or AMOLED variants.
4. The preset blocks do not set `--card`, `--secondary`, `--muted`, `--border`,
   `--foreground`, `--primary-foreground`, so most presets render with the ink
   surfaces and only change one accent.
5. `--brand-*` names are the de-facto token layer; semantic names are a thin
   shadcn mapping on top. There are no `surface-2`, `text-faint`, `overlay`,
   `selection`, `skeleton` or `shadow` semantics.
6. No `--sheet-*` tokens exist despite sheet-specific styling; overlays and
   bottom sheets hard-code black.
7. Status-bar/manifest colours are static and do not follow the selected mode.
8. `TOKENS` in `src/lib/tokens.ts` duplicates raw dark colours in TypeScript.

## 2. Routes and shared surfaces

### Routes (53 files)

Landing/auth: `index`, `login`, `signup`, `reset-password`, `claim`, `join.$code`,
`join-realm.$code`, `tutorial`.

App shell: `__root`, `_app`.

Core product: `feed`, `explore`, `pulse`, `reels`, `p.$postId`, `tag.$tag`,
`notifications`, `bookmarks`, `search` (through explore/tag), `shop`, `drops`,
`leaderboard`, `badges`, `games`, `draw-party`, `embed.draw-party`,
`badge-preview`, `rizz-coach`.

Social: `dms`, `dm.$userId`, `chat-stories`, `groups`, `g.$id`, `realms`,
`r.$slug`, `r.$slug.$channel`, `r.$slug_.settings`, `u.$username`,
`settings/profile`, `moderation`.

Media/live: `live.$roomId`, `call.$userId`, `cat-studio`.

Settings: `settings/index`, `settings/appearance`, `settings/notifications`,
`settings/preferences`, `settings/voice`, `settings/blocked`,
`settings/account`, `purify`.

API routes are server code and are out of scope for colour migration.

### Shared components (282 files, grouped)

- **Primitives:** `ui/button`, `input`, `textarea`, `card`, `tabs`, `badge`,
  `avatar`, `GlassToast`, `skeleton`, `sheet`, `drawer`, `dialog`,
  `alert-dialog`, `confirm-dialog`, `popover`, `command`, `select`, `switch`,
  `checkbox`, `radio-group`, `slider`, `progress`, `separator`, `scroll-area`,
  `segmented-control`, `icon-button`, `close-button`, `icon-tile`,
  `choice-mark`, `responsive-overlay`, `swipe-sheet`, `action-menu`,
  `sidebar`, `chart`, `sonner`.
- **Shell/navigation:** `AppShell`, `AccountMenu`, `CommandPalette`,
  `KeyboardShortcuts`, `FullScreenLayer`, `AppOverlays`, `AppLoader`,
  `NightclubCanvas`, `ReelsRealmRail`, `TrendingTagsRail`, `StoriesStrip`.
- **Feed/profile:** `PostCard`, `PostComposer`, `PostCommentsSheet`,
  `ProfilePreview`, `MediaFrame`, `RizzVideoPlayer`, `ExternalVideoEmbed`,
  `FollowSuggestions`, `MarkdownText`, `MentionAutocomplete`, `RizzCat`,
  `BadgesMark`, `OfficialRizzBadge`, `VerifiedCreatorTag`, `FeedSideDiscussion`.
- **Chat:** `chat/*` (composer, messages, reactions, attachments, wallpapers,
  voice notes, call overlays, link previews), `chatstory/*`, `comments/*`.
- **Realms/forums:** `realms/*`, `forum/*`.
- **Live/voice:** `live/*`, `voice/*`, `presence/*`.
- **Create/media:** `create/*`, `story/*`, `media/*`, `emoji/*`, `gifts/*`,
  `music/*`, `reactions/*`, `effects/*`.
- **Games:** `games/*`, `draw-party/*`, `GameLauncher`, `GameIcon`.
- **Commerce/social:** `bounties/*`, `shop` (route + `effects/*`), `notifications/*`,
  `official/*`, `onboarding/*`, `purify/*`, `share/*`, `social/*`, `bots/*`,
  `automod/*`, `knock/*`, `rizz-coach/*`, `rizzy/*`.

## 3. Hardcoded-colour inventory

Totals across `src/**/*.{ts,tsx,css}` (excluding `public/`):

| Category | Occurrences |
| --- | ---: |
| Hex literals | 2,004 |
| Functional colours (`rgb/hsl/oklch/…`) | 390 |
| Tailwind palette classes (`bg-white/10`, `text-lime-400`, …) | 2,791 |
| SVG `fill`/`stroke` hex | 216 |
| Gradients | 246 |
| Shadow utilities | 311 |
| Inline style colour props | 74 |
| **Total** | **6,032** |

292 of 570 source files contain at least one raw colour. `src/styles.css` alone
contains 504 raw-colour occurrences (half of them component-level, not tokens).

### Worst offenders (non-token files)

| File | Total | Hex | Palette classes | Notes |
| --- | ---: | ---: | ---: | --- |
| `components/StoryComposer.tsx` | 169 | 67 | 79 | Canvas + camera + stickers, forced dark |
| `components/rizzy/Rizzy.tsx` | 149 | 79 | 0 | Mascot SVG/CSS art |
| `components/draw-party/DrawPartyGame.tsx` | 141 | 100 | 41 | Canvas drawing colours |
| `components/gifts/rocket-launch.css` | 122 | 42 | 50 | Gift takeover art |
| `features/cat-studio/parts.ts` | 118 | 61 | 57 | Avatar/cat art data |
| `routes/_app/r.$slug_.settings.tsx` | 108 | 6 | 101 | Realm settings UI |
| `routes/badge-preview.tsx` | 96 | 32 | 32 | Badge art preview |
| `routes/_app/reels.tsx` | 90 | 0 | 77 | Immersive reels UI |
| `components/gifts/RocketLaunch.tsx` | 89 | 53 | 36 | Gift takeover |
| `components/account/AccountMenu.tsx` | 88 | 44 | 34 | Menus/sheets |
| `components/profile/BannerGradientPicker.tsx` | 85 | 44 | 29 | Gradient presets |
| `components/live/LiveStudioSheet.tsx` | 70 | 7 | 59 | Live host sheet |
| `components/voice/VoiceCallView.tsx` | 68 | 15 | 51 | Immersive call |
| `components/live/LiveAudienceDock.tsx` | 66 | 13 | 48 | Live overlay |
| `components/live/LiveHostStage.tsx` | 66 | 11 | 48 | Live stage |
| `routes/_app/u.$username.tsx` | 65 | 0 | 57 | Profile page |
| `components/profile/ProfileCard.tsx` | 64 | 41 | 23 | Profile card |
| `components/profile/BannerGradientPicker.tsx` | 85 | 44 | 29 | Banner art |
| `routes/_app/badges.tsx` | 59 | 13 | 41 | Badge collection |
| `components/presence/StatusDot.tsx` | 58 | 44 | 2 | Presence colours in TS |
| `routes/_app/bots.developer.tsx` | 57 | 0 | 57 | Developer forms |
| `components/bounties/BountyCard.tsx` | 55 | 0 | 48 | Bounty cards |
| `components/onboarding/welcome-tour.css` | 52 | 12 | 35 | Tour |
| `lib/banner.ts` | 52 | 39 | 0 | Banner gradients |
| `components/ExternalVideoEmbed.tsx` | 51 | 7 | 19 | Video chrome |
| `routes/_app/realms.tsx` | 51 | 8 | 36 | Realm list |
| `components/FollowSuggestions.tsx` | 50 | 46 | 2 | JS palette |
| `components/StoriesStrip.tsx` | 48 | 7 | 31 | Story rings/overlays |
| `components/live/DemoLiveStage.tsx` | 47 | 11 | 29 | Demo stage |
| `components/realms/RealmChannelsManager.tsx` | 47 | 1 | 44 | Channel manager |
| `components/ProfilePreview.tsx` | 43 | 6 | 35 | Profile sheet |

### Dominant raw utilities

| Utility | Count | Correct semantic home |
| --- | ---: | --- |
| `border-white/10` | 772 | `border-divider` (hairline) |
| `text-white` | 167 | `text-foreground` or `text-media-text` |
| `bg-white/[0.03]` | 148 | `bg-foreground/[0.03]` |
| `bg-white/5` | 142 | `bg-foreground/5` |
| `bg-white/10` | 121 | `bg-foreground/10` |
| `bg-white/[0.04]` | 79 | `bg-foreground/[0.04]` |
| `bg-white/[0.06]` | 76 | `bg-foreground/[0.06]` |
| `border-white/15` | 70 | `border-divider` |
| `border-white/5` | 68 | `border-divider` |
| `bg-black/40` | 34 | `bg-overlay/40` |
| `bg-black/55` | 31 | `bg-overlay/55` |
| `text-amber-*` | 58 | `text-warning` |
| `bg-emerald-*` / `text-emerald-*` | 50 | `bg-success` / `text-success` |
| `text-rose-*` / `bg-red-*` | ~20 | `text-danger` / `bg-danger` |
| `bg-[#c8ff3d]` / `text-[#c8ff3d]` | 80 | `bg-primary` / `text-primary` |
| `bg-[#141416]` / `bg-[#1c1c1f]` | 56 | `bg-surface` / `bg-surface-2` |
| `border-[#2a2a2e]` | 33 | `border-divider` |

## 4. Forced-dark / immersive surfaces

These are intentionally dark today and must keep their own dark token set in
every theme/mode:

- Media viewer (`components/media/MediaViewer.tsx`), full-screen video
  (`RizzVideoPlayer`, `ExternalVideoEmbed`), story viewer/composer camera.
- Reels screen and reel comments/media overlays.
- Live room host/viewer/audience stages and the live studio sheet.
- Voice call screen (`call.$userId`) and `VoiceCallView`, voice/channel overlays.
- Game overlays and canvases (`games/*`, `draw-party/*`), gift takeovers,
  `NightclubCanvas`.
- Camera capture in `StoryComposer`, avatar/cat rendering.
- Boot splash (`__root.tsx` inline `<style>` + inline styles).

The landing page and auth are **not** forced dark, but they are effectively
dark-only today because the preset tokens do not provide a complete light theme.
Sheets, dialogs, toasts and popovers inherit those incomplete tokens and also
flash before theme effects run.

## 5. Found but not fixed (non-theme)

- `ThemeProvider` reads `profile.theme_*` and localStorage, but never validates
  unknown values; a bad DB value silently produces unstyled defaults.
- `/api/me` is the profile source; appearance writes go straight to Supabase
  from the client. This is existing behaviour and is being left intact.
- No `auto` media-query listener; the audit calls this out because Phase 1 fixes
  it as part of the theme application path.
- Some route metadata still references the old `rizz-gradient-og.jpg` image.
  This is marketing artwork, not an app token; left alone.
- The manifest has one SVG icon for all sizes/purposes. Not theme-related; left
  alone.
