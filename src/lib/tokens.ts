/**
 * RIZZ Design Tokens — Single Source of Truth
 *
 * Theme values live in src/styles.css; this file only exposes semantic names
 * Flat hierarchy. No purple/teal gradients or glow blooms.
 */

export const TOKENS = {
  colors: {
    bg: "var(--bg)",
    surface: "var(--surface)",
    surface2: "var(--surface-2)",
    border: "var(--border)",
    text: "var(--text)",
    textMuted: "var(--text-muted)",
    accent: "var(--accent)",
    onAccent: "var(--accent-contrast)",
    danger: "var(--danger)",
  },
  presence: {
    online: "var(--presence-online)",
    idle: "var(--presence-idle)",
    dnd: "var(--presence-dnd)",
    invisible: "var(--text-faint)",
    offline: "var(--presence-offline)",
  },
  rarities: {
    common: "var(--rarity-common)",
    rare: "var(--rarity-rare)",
    epic: "var(--rarity-epic)",
    legendary: "var(--rarity-legendary)",
    mythic: "var(--rarity-mythic)",
  },
  space: {
    4: "4px",
    8: "8px",
    12: "12px",
    16: "16px",
    24: "24px",
  },
  gutter: {
    mobile: "12px",
    tablet: "16px",
    desktop: "24px",
  },
  radii: {
    sm: "4px",
    md: "6px",
    lg: "8px",
    card: "10px",
    pill: "9999px",
  },
  sizes: {
    xs: { box: "20px", glyph: "11px" },
    sm: { box: "28px", glyph: "15px" },
    md: { box: "36px", glyph: "18px" },
    lg: { box: "44px", glyph: "22px" }, // 44px min touch target
    xl: { box: "52px", glyph: "26px" },
  },
  zIndex: {
    content: 0,
    sticky: 20,
    nav: 30,
    fullscreen: 70,
    overlay: 100,
    popover: 150,
    toast: 200,
  },
  motion: {
    fast: "150ms",
    normal: "250ms",
    slow: "350ms",
  },
} as const;

export type ColorRole = keyof typeof TOKENS.colors;
export type PresenceState = keyof typeof TOKENS.presence;
export type RarityRole = keyof typeof TOKENS.rarities;
export type TileSizeRole = keyof typeof TOKENS.sizes;
