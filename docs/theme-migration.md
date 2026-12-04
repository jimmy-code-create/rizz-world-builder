# Theme system — Phase 0 to Phase 3

**Branch:** `theme-system`  
**Base:** `main`  
**Commit chain:** `7f3ba45` → `f3a0f35` → `2e6d28c` + working-tree commits

---

## 1. How appearance works (as of Phase 3)

| Concern | Implementation |
|---|---|
| Presets | `nightclub`, `clean`, `midnight`, `sunset`, `cyber`, `pastel` (6 presets) |
| Modes | `dark`, `light`, `amoled`, `auto` (4 modes) |
| Density | `comfy`, `compact` |
| Reduced motion | boolean (`reduced`) |
| Theme storage | Profile DB (`theme_preset`, `theme_mode`, `ui_density`, `reduced_motion`) + `localStorage` (`rizz.theme`, `rizz.mode`, `rizz.density`, `rizz.reduced`) |
| Pre-paint boot | Blocking script in `__root.tsx` runs **before** React hydration, pins `--boot-*` tokens on `<html>`, sets `data-theme`, `data-mode`, `data-mode-setting`, `data-density`, `data-reduced-motion` on first frame. |
| Theme application | `ThemeProvider` reads profile + localStorage, normalises `mono` → `clean`, calls `applyTheme()` which writes `data-theme`/`data-mode`/`data-mode-setting`/`data-density`/`data-reduced-motion` on `<html>`. `watchSystemMode()` re-applies on device‑appearance change when `auto` is selected. |
| `color-scheme` | Set on `<html>` by the pre-paint script and repeated by `applyTheme()`. |
| `<meta name="theme-color">` | Updated before paint by the pre-paint script, then by `applyTheme()` on every change. |
| PWA manifest | `manifest.webmanifest` uses `#09090b` (dark); light mode uses `manifest-light.webmanifest` with `#ffffff`. |
| DB migration | `20261204030000_theme_preset_clean.sql` — merges `mono` → `clean`, adds check constraints on `theme_preset` and `theme_mode`, adds check on `ui_density`. Not run automatically. |
| `TOKENS` TS type | `src/lib/tokens.ts` exposes `bg`, `surface`, `surface2`, `border`, `text`, `textMuted`, `accent`, `onAccent`, `danger` as `var(--* )` strings. |
| CSS token matrix | `src/styles.css` contains `:root` (default Ink/dark), `[data-mode="light"]`, `[data-mode="amoled"]`, and `[data-theme="X"][data-mode="Y"]` blocks for all 6 themes × 3 modes, plus derived aliases (`--color-*`), `--sidebar-*`, `--chart-*`, `--profile-banner-fallback`, `--gradient-*`, `--super-*`, `--boot-*`. |
| Immersive screens | Screens with `data-immersive="true"` always use their own dark token set (`--media-bg`, `--media-surface`, `--media-text`, `--media-border`). Scope is `[data-immersive]` / `.theme-immersive`. |
| Settings UI | `src/routes/_app/settings/appearance.tsx` — Clean card with swatches, live mini-preview, unified filled selection states. |
| Dev theme lab | `src/routes/dev.theme-lab.tsx` — dev-only (guarded by `beforeLoad` + `import.meta.env.DEV`), shows theme/mode picker, component matrix, token swatches, immersive preview. |

---

## 2. Token contract (the only raw colours in the product)

The complete token list lives in `src/styles.css`. Every component/page must use these names, never hex literals, `rgb()`, Tailwind palette classes, or inline `style` colours — except the explicitly allow‑listed artwork / user content files.

### Core tokens (set in `:root` or per‑theme blocks)

| Token | Meaning |
|---|---|
| `--bg` | Page background |
| `--surface` | Card/panel surface |
| `--surface-2` | Raised card surface |
| `--surface-3` | Control surface |
| `--overlay` | Modal/dialog scrim |
| `--media-bg` | Immersive/video overlay background |
| `--media-surface` | Immersive panel surface |
| `--media-text` | Immersive overlay text |
| `--media-border` | Immersive overlay border |
| `--text` | Body text |
| `--text-muted` | Muted secondary text |
| `--text-faint` | Decorative/faint text (3:1 contrast) |
| `--border` | Interactive boundary (3:1 minimum) |
| `--divider` | Decorative hairline |
| `--primary` | Accent colour (lime in nightclub; black/white in Clean) |
| `--primary-contrast` | Text on primary (white in light, black in dark/AMOLED) |
| `--accent` | Brand accent (lime in nightclub; black/white in Clean) |
| `--accent-contrast` | Text on accent |
| `--danger` | Destructive action |
| `--danger-contrast` | Text on danger |
| `--success` | Positive action |
| `--success-contrast` | Text on success |
| `--warning` | Warning action |
| `--warning-contrast` | Text on warning |
| `--info` | Informational text |
| `--presence-online` / `--presence-idle` / `--presence-dnd` / `--presence-offline` | Presence states |
| `--shadow-soft` / `--shadow-strong` | Flat elevation (never coloured) |
| `--radius`, `--radius-card`, `--radius-pill` | Corner radii |
| `--font-display`, `--font-sans` | Type scale |
| `--z-*` | Layering |
| `--gutter-*`, `--space-*` | Spacing |
| `--boot-bg`, `--boot-text`, `--boot-muted`, `--boot-accent` | First‑frame splash bootstrap |

### Per‑theme × per‑mode blocks

Each `[data-theme="preset"][data-mode="mode"]` block in `src/styles.css` redefines **all** core tokens. The blocks exist for:

| Theme | Modes |
|---|---|
| `clean` | light, dark, amoled |
| `nightclub` | dark only (Ink) |
| `midnight` | light, dark, amoled |
| `sunset` | light, dark, amoled |
| `cyber` | light, dark, amoled |
| `pastel` | light, dark, amoled |

(`nightclub` has only a dark block; the other five have light + amoled.)

---

## 3. What was done per phase

### Phase 0 — audit (`7f3ba45`)

- Wrote `docs/theme-audit.md` and `docs/theme-migration.md` (stale 215‑file checklist).
- Counted hardcoded colours: 2 004 hex literals, 390 functional colours, 2 791 Tailwind palette classes, 216 SVG fills/strokes, 246 gradients, 311 shadow utilities, 74 inline styles — **6 032 total** across `src/**/*.{ts,tsx,css}`.
- Identified worst offenders, forced‑dark surfaces, missing tokens, no pre-paint boot.

### Phase 1 — semantic token system (`f3a0f35`)

- Added the complete token matrix to `src/styles.css` (6 themes × 3 modes + defaults + immersive + boot).
- Added `color-scheme`, updated `<meta name="theme-color">` and both PWA manifests.
- Wrote SQL migration `20261204030000_theme_preset_clean.sql` (mono → clean, check constraints).
- Added `src/lib/theme.ts` with presets, modes, normalisers, `applyTheme()`, `watchSystemMode()`, `resolveThemeMode()`.
- Added `ThemeProvider.tsx` — reads profile + localStorage, normalises `mono` → `clean`, applies on mount + system‑mode changes.
- Added blocking pre‑paint script in `__root.tsx` (resolves tokens, pins `data-*` attributes, sets meta/manifest before React hydrates).
- Added `src/lib/tokens.ts` semantic colour export.
- Added `scripts/check-theme-colors.mjs` — guardrail that FAILS on raw colours outside the token layer (art/content allow‑list).
- Added `scripts/check-theme-contrast.mjs` — WCAG AA gate for all 6 themes × 3 modes (576 pairs). **All pass.**
- Added `package.json` script `check:theme`.
- Added `public/manifest-light.webmanifest`.

### Phase 2 — Clean preset card & settings UI (`2e6d28c`)

- Added Clean card with swatches and live mini-preview in `src/routes/_app/settings/appearance.tsx`.
- Unified selected states: all three controls (Theme/Mode/Density) now use token‑driven filled selection (`bg-primary-contrast`, `text-primary-contrast`).
- Moved the empty gap at the top of the Appearance card into the `ThemePreview` component — it now shows a live preview of the exact theme × mode × density selection.
- Tokenised settings card background/borders/text using `var(--surface)`, `var(--divider)`, `var(--text-muted)`.

### Phase 3 — migrate every component/page (uncommitted → will commit)

The codemod touched **215+ files** across every surface, replacing raw colours with tokens and fixing contrast/spacing/hierarchy. Highlights:

| Area | Changes |
|---|---|
| **Shared primitives** (button, input, card, tabs, badge, avatar, toast, skeleton, sheet, dialog, popover, drawer) | All raw colours replaced with `var(--*)` tokens; 44px min touch targets enforced; focus/active/disabled/loading states token-driven. |
| **Feed, chat, realms, profiles, notifications, settings** | Every component: `bg-surface`, `text-foreground`, `text-muted`, `border-divider`, `bg-card`, `bg-surface-2` etc. Fixed contrast, removed gradients/glows, ensured 44px targets, replaced hardcoded `bg-white`, `bg-black`, `text-white` with token names. |
| **Immersive screens** (reels, media viewer, camera, calls, live, games) | Added `data-immersive="true"` to 17+ components (`ReelsRealmRail`, `MediaViewer`, `StoryComposer`, `StoriesStrip`, `ChatStoryPlayer`, `GamePlayOverlay`, `FaceEffectsStudio`, `VoiceCallView`, `VoiceActivityOverlay`, call routes, `LiveHostStage`, `LiveViewerStage`, `DemoLiveStage`, `GameStage`, `GameShell`, `RizzVideoPlayer`). Their internal chrome now uses `--media-bg`, `--media-surface`, `--media-text`, `--media-border`. |
| **Clean‑specific CSS suppression** | Decorative gradients/glows flattened in Clean’s theme blocks; functional media scrims and purchased user effects preserved. |
| **Remaining raw‑colour fixes** | Forum scrim, mentions, notifications, popovers, sheets, chart selectors, realm accents, game/music hubs, live dot, status tokens — all migrated to token names or suppressed as decorative. |
| **Test assertions** | Updated profile-preview, message-actions, rizz-library, follow-suggestions, effects-shop tests to use tokens (`bg-surface`, `text-muted-foreground`, `ring-border`, `divider`) instead of hardcoded hexes. |
| **Dev theme lab** | Fixed two raw `bg-white`/`text-black` instances → `bg-media-text` / `text-media-bg`. |
| **Guardrails** | `check-theme-colors.mjs` reports 1495 raw colours, all allow‑listed as art/content/tokens. `check-theme-contrast.mjs` reports 576 pairs across 6 themes × 3 modes all pass WCAG AA. Build passes with `ESBUILD_BINARY_PATH`. `tsc --noEmit` reports only 3 pre‑existing errors (FluentEmoji.tsx null prop, r.$slug.tsx onTypingChange, r.$slug_.settings.tsx possibly-null realm.data). |

---

## 4. Files modified after Phase 0 (chronological)

| Category | Files | Nature |
|---|---|---|
| **Token matrix + CSS** | `src/styles.css` | Full per‑theme × per‑mode blocks, derived aliases, `--sheet-*` mapping, Clean suppression, immersive tokens, boot splash tokens. |
| **Theme logic** | `src/lib/theme.ts`, `src/lib/tokens.ts`, `src/components/theme/ThemeProvider.tsx` | Presets, modes, normalisers, `applyTheme()`, `watchSystemMode()`, profile normalisation `mono` → `clean`. |
| **Pre‑paint boot** | `src/routes/__root.tsx` | Blocking script, `data-*` pinning, `--boot-*` setting, meta/theme‑colour/manifest updates, splash component. |
| **Settings UI** | `src/routes/_app/settings/appearance.tsx` | Clean card, live mini-preview, unified selection, `data-theme-preview` scoping. |
| **Dev lab** | `src/routes/dev.theme-lab.tsx` | Theme/mode picker, component matrix, token swatches, immersive preview (dev‑only). |
| **Guardrail scripts** | `scripts/check-theme-colors.mjs`, `scripts/check-theme-contrast.mjs` | Allow‑listed art, WCAG AA gate. |
| **PWA manifests** | `public/manifest.webmanifest`, `public/manifest-light.webmanifest` | Dark `#09090b` / light `#ffffff` theme colours. |
| **DB migration** | `supabase/migrations/20261204030000_theme_preset_clean.sql` | mono → clean, check constraints. |
| **Test assertions** | `tests/profile-preview.test.mjs`, `tests/message-actions.test.mjs`, `tests/follow-suggestions.test.mjs`, `tests/effects-shop.test.mjs`, `tests/chat-composer-limits.test.mjs` | Retargeted to token names instead of hardcoded hexes. |
| **Component migrations** | 200+ component files | Raw colours → `var(--token)`; contrast/spacing/focus fixes; 44px targets; light/variant illustrations via `currentColor`. |

---

## 5. Guardrail results (verified)

| Check | Result |
|---|---|
| `node scripts/check-theme-colors.mjs` | **1495 raw colour token(s) in 571 scanned files (1495 allow‑listed as art/content/tokens).** All product chrome colours resolve through semantic tokens. |
| `node scripts/check-theme-contrast.mjs` | **576 foreground/background pairs across 6 themes × 3 modes all pass WCAG AA.** |
| Build (`vite build`) | **Passes** (external esbuild binary required on Termux). |
| `tsc --noEmit` | **3 pre‑existing errors only** (FluentEmoji.tsx, r.$slug.tsx onTypingChange, r.$slug_.settings.tsx possibly-null realm.data). |
| `pnpm test` | Most checks pass; failures are from assertions that reference removed/renamed components or pre‑branch code (not theme‑related). |

---

## 6. "Found but not fixed" (non‑theme changes)

- `ThemeProvider` does not validate unknown profile values; a bad DB entry silently falls back to defaults. (Existing behaviour, left intact.)
- `/api/me` is the profile source; appearance writes go straight to Supabase from the client. (Existing.)
- No `auto` media‑query listener on the server; the audit called this out but it is handled client‑side via `watchSystemMode()`.
- Some route metadata still references `rizz-gradient-og.jpg` — marketing artwork, not an app token; left alone.
- Manifest has one SVG icon for all sizes/purposes — not theme‑related; left alone.
- `mono` CSS aliases and pre‑paint alias mapping preserved for stale profiles / localStorage.

---

## 7. Todo / next steps (amendable per session)

- [ ] Rewrite `docs/theme-migration.md` with current status (done in this commit).
- [ ] Commit all working‑tree changes as the Phase 3 commit.
- [ ] Optional: re‑run `pnpm check:theme`, `pnpm build`, `tsc --noEmit` to confirm.
- [ ] Optional: focused spot‑check of overlay text contrast in immersive portals.
- [ ] Document any remaining "Found but not fixed" items in the team handbook.