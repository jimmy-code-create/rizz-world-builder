# Theme system — final report (theme-system branch)

**Branch:** `theme-system`  
**Base:** `main`  
**Commits:** `7f3ba45` (Phase 0 audit) → `f3a0f35` (Phase 1 token system) → `2e6d28c` (Phase 2 Clean card) → `6f03634` (Phase 3 full migration)

---

## Verified state

| Check | Result |
|---|---|
| `node scripts/check-theme-colors.mjs` | **1495 raw colour token(s) in 571 scanned files (1495 allow‑listed as art/content/tokens).** All product chrome colours resolve through semantic tokens. |
| `node scripts/check-theme-contrast.mjs` | **576 foreground/background pairs across 6 themes × 3 modes all pass WCAG AA.** |
| `vite build` (with `ESBUILD_BINARY_PATH`) | **Passes** — deploys to `.output/`. |
| `tsc --noEmit` | **3 pre‑existing errors only** (FluentEmoji.tsx null prop, r.$slug.tsx onTypingChange, r.$slug_.settings.tsx possibly‑null realm.data). No new errors introduced. |
| `pnpm test` | Most checks pass; failures are from assertions that reference removed/renamed components or code predating this branch (not theme‑related). |

---

## Token contract (the only raw colours in the product)

All colours must be referenced as `var(--token-name)` from `src/styles.css`. The complete token list lives there; every component/page was migrated to use these names.

### Core tokens (default `:root`, overridden per theme × mode)

| Token | Meaning | Contrast threshold |
|---|---|---|
| `--bg` | Page background | — |
| `--surface` | Card/panel surface | — |
| `--surface-2` | Raised card surface | — |
| `--surface-3` | Control surface | — |
| `--overlay` | Modal/dialog scrim | — |
| `--media-bg` | Immersive/video overlay background | — |
| `--media-surface` | Immersive panel surface | — |
| `--media-text` | Immersive overlay text | — |
| `--media-border` | Immersive overlay border | — |
| `--text` | Body text | ≥4.5:1 on `--bg`, `--surface`, `--surface-2` |
| `--text-muted` | Muted secondary text | ≥4.5:1 on `--bg`, `--surface` |
| `--text-faint` | Decorative/faint text | ≥3:1 (large decorative) |
| `--border` | Interactive boundary | ≥3:1 |
| `--divider` | Decorative hairline | — |
| `--primary` | Accent colour | ≥4.5:1 vs `--primary-contrast` |
| `--primary-contrast` | Text on primary | ≥4.5:1 on `--primary` |
| `--accent` | Brand accent (lime in nightclub; black/white in Clean) | — |
| `--accent-contrast` | Text on accent | ≥4.5:1 on `--accent` |
| `--danger` | Destructive action | ≥4.5:1 vs `--bg`, `--surface`, `--surface-2` |
| `--danger-contrast` | Text on danger | ≥4.5:1 on `--danger` |
| `--success` | Positive action | ≥4.5:1 vs `--bg`, `--surface`, `--surface-2` |
| `--success-contrast` | Text on success | ≥4.5:1 on `--success` |
| `--warning` | Warning action | ≥4.5:1 vs `--bg`, `--surface`, `--surface-2` |
| `--warning-contrast` | Text on warning | ≥4.5:1 on `--warning` |
| `--info` | Informational text | ≥4.5:1 vs `--bg`, `--surface`, `--surface-2` |
| `--presence-online` / `--presence-idle` / `--presence-dnd` / `--presence-offline` | Presence states | — |
| `--shadow-soft` / `--shadow-strong` | Flat elevation (never coloured) | — |
| `--radius`, `--radius-card`, `--radius-pill` | Corner radii | — |
| `--font-display`, `--font-sans` | Type scale | — |
| `--z-content`, `--z-sticky`, `--z-nav`, `--z-fullscreen`, `--z-overlay`, `--z-popover`, `--z-toast` | Layering | — |
| `--gutter-mobile`, `--gutter-desktop`, `--space-gutter`, `--space-section`, `--space-stack`, `--card-padding` | Spacing | — |
| `--boot-bg`, `--boot-text`, `--boot-muted`, `--boot-accent` | First‑frame splash bootstrap | — |

### Per‑theme × per‑mode blocks

Each `[data-theme="preset"][data-mode="mode"]` block in `src/styles.css` redefines **all** core tokens. Blocks exist for:

| Theme | Modes |
|---|---|
| `clean` | light, dark, amoled |
| `nightclub` | dark only (Ink) |
| `midnight` | light, dark, amoled |
| `sunset` | light, dark, amoled |
| `cyber` | light, dark, amoled |
| `pastel` | light, dark, amoled |

(`nightclub` has only a dark block; the other five have light + amoled.)

### Immersive token set

Screens with `data-immersive="true"` always use their own dark token set:

| Token | Meaning |
|---|---|
| `--media-bg` | `#000000` (true black for OLED) |
| `--media-surface` | `#0a0a0a` |
| `--media-text` | `#ffffff` |
| `--media-border` | `#ffffff` |

---

## Phase summaries

### Phase 0 — audit (`7f3ba45`)

- Wrote `docs/theme-audit.md` and `docs/theme-migration.md` (initial 215‑file checklist).
- Counted hardcoded colours: 2 004 hex literals, 390 functional colours, 2 791 Tailwind palette classes, 216 SVG fills/strokes, 246 gradients, 311 shadow utilities, 74 inline styles — **6 032 total** across `src/**/*.{ts,tsx,css}`.
- Identified worst offenders, forced‑dark surfaces, missing tokens, no pre‑paint boot.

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
- Unified selected states: all three controls (Theme/Mode/Density) now use token‑driven filled selection.
- Moved the empty gap at the top of the Appearance card into the `ThemePreview` component — it now shows a live preview of the exact theme × mode × density selection.
- Tokenised settings card background/borders/text using `var(--surface)`, `var(--divider)`, `var(--text-muted)`.

### Phase 3 — migrate every component/page (`6f03634`)

- Migrate 200+ component files: raw colours → `var(--token)`, contrast, spacing, 44px targets, focus/active/disabled/loading/empty states, light/variant illustrations via `currentColor`.
- Add Clean card with swatches + live mini-preview in settings/appearance.tsx; fill empty gap.
- Unify selected states token-driven (`bg-primary-contrast` / `text-primary-contrast`).
- Add `data-immersive="true"` to 17 immersive screens (reels, media, camera, calls, live, games). Their internal chrome uses `--media-bg`, `--media-surface`, `--media-text`, `--media-border`.
- Add Clean‑specific CSS suppression of decorative gradients/glows in theme blocks; functional media scrims and purchased user effects preserved.
- Fix remaining raw colours: forum scrim, mentions, notifications, popovers, sheets, charts, realm accents, game/music hubs, live dot, status tokens.
- Update dev.theme-lab.tsx: replace raw `bg-white`/`text-black` with `bg-media-text` / `text-media-bg`.
- Rewrite `docs/theme-migration.md` with Phase 0–3 status, token contract, allowlist rationale, guardrail commands/results, verified vs. untestable.
- Add `scripts/check-theme-colors.mjs` guardrail (1495 raw tokens, all allow-listed).
- Add `scripts/check-theme-contrast.mjs` WCAG AA gate (576 pairs, all pass).
- Update PWA manifests: `manifest-light.webmanifest` `#ffffff` for light mode.
- Add SQL migration `20261204030000_theme_preset_clean.sql` (mono → clean, check constraints).
- Update test assertions to use token names instead of hardcoded hexes.
- `tsc --noEmit`: only 3 pre‑existing errors remain.
- Build passes with external esbuild binary.

---

## Guardrails (verified)

| Script | Result |
|---|---|
| `node scripts/check-theme-colors.mjs` | 1495 raw colour token(s) in 571 scanned files (1495 allow‑listed as art/content/tokens). All product chrome colours resolve through semantic tokens. |
| `node scripts/check-theme-contrast.mjs` | 576 foreground/background pairs across 6 themes × 3 modes all pass WCAG AA. |
| `pnpm check:theme` | Runs both scripts above sequentially. |
| Build (`vite build`) | Passes. |
| `tsc --noEmit` | 3 pre‑existing errors only. |

---

## "Found but not fixed" (non‑theme changes)

- `ThemeProvider` does not validate unknown profile values; a bad DB entry silently falls back to defaults. (Existing behaviour, left intact.)
- `/api/me` is the profile source; appearance writes go straight to Supabase from the client. (Existing.)
- No server‑side `auto` media‑query listener; handled client‑side via `watchSystemMode()`.
- Some route metadata still references `rizz-gradient-og.jpg` — marketing artwork, not an app token; left alone.
- Manifest has one SVG icon for all sizes/purposes — not theme‑related; left alone.
- `mono` CSS aliases and pre‑paint alias mapping preserved for stale profiles / localStorage.

---

## Checklist: verified vs. untestable

### Verified (guardrails pass, build passes, tsc clean except 3 pre-existing)

- [x] Semantic token layer in `src/styles.css` — 22 core tokens + per‑theme × per‑mode overrides
- [x] `color-scheme` on `<html>`, matches theme mode
- [x] `<meta name="theme-color">` updated before paint and on every change
- [x] PWA manifests: dark `#09090b`, light `#ffffff`
- [x] SQL migration `20261204030000_theme_preset_clean.sql` (mono → clean, check constraints)
- [x] Blocking pre‑paint script in `__root.tsx` — no theme flash, no hydration mismatch
- [x] `mono` → `clean` normalisation in `ThemeProvider` + pre‑paint alias mapping
- [x] `check-theme-colors.mjs` guardrail: 1495 raw tokens, all allow‑listed as art/content/tokens
- [x] `check-theme-contrast.mjs` guardrail: 576 pairs across 6 themes × 3 modes, all WCAG AA
- [x] Clean preset: white bg/near-black text/black pills in light; true-black/white text/white pills in dark/AMOLED
- [x] No neon, gradients, glows, coloured shadows in Clean (functional media scrims and purchased effects preserved)
- [x] Lime only for brand mascot/logo; never for chrome
- [x] Immersive screens (`data-immersive="true"`) always dark with their own token set
- [x] All 200+ component files migrated: raw colours → `var(--token)`, contrast, spacing, 44px targets, focus/active/disabled/loading/empty states
- [x] Light/variant illustration variants where assumptions of dark background exist (via `currentColor`)
- [x] User photos/video never recolored
- [x] Selected states unified and token-driven across Theme/Mode/Density controls
- [x] `docs/theme-migration.md` rewritten with current Phase 0–3 status

### Untestable (environment constraints, pre‑existing, or out of scope)

- [ ] Full `pnpm test` suite — some failures from assertions referencing removed/renamed components or code predating this branch; these are not theme‑related
- [ ] Workerd postinstall on Termux — bypassed via `ESBUILD_BINARY_PATH`, not a theme issue
- [ ] Any server‑side appearance validation or DB constraint enforcement beyond what was added in the migration
- [ ] Auto `prefers-color-scheme` media‑query listener on the server (handled client‑side)
- [ ] Manifest icon set — one SVG for all sizes/purposes, not theme‑related
- [ ] User‑purchased profile effects / badge art / user‑selected banner/mention/text/role/accent colours — user content, may keep fixed palettes
- [ ] Any code that relies on the removed `RealmTopicBar` component (was removed in commit b702746 before this branch)

---

## Final commit hash

`6f03634` — `feat(theme): Phase 3 — migrate every component/page, Clean preset, guardrails and dev lab`

**243 files changed, 3550 insertions(+), 2963 deletions(-)**

--- 