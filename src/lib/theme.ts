export type ThemePreset = "nightclub" | "midnight" | "sunset" | "cyber" | "clean" | "pastel";
export type ThemeMode = "dark" | "light" | "amoled" | "auto";
export type ResolvedThemeMode = "dark" | "light" | "amoled";
export type Density = "comfy" | "compact";

const THEME_IDS: ThemePreset[] = ["nightclub", "midnight", "sunset", "cyber", "clean", "pastel"];
const THEME_MODE_IDS: ThemeMode[] = ["dark", "light", "amoled", "auto"];

/**
 * The modes someone can pick, in the order the settings screen shows them.
 *
 * "amoled" is the true-black variant of dark: on an OLED panel a #000 surface
 * draws no light at all, so cards step up to a visible near-black and borders
 * carry the separation that shadows used to.
 */
export const THEME_MODES: { id: ThemeMode; label: string; hint: string }[] = [
  { id: "dark", label: "Dark", hint: "Deep surfaces, quiet contrast" },
  { id: "light", label: "Light", hint: "Paper surfaces, ink text" },
  { id: "amoled", label: "AMOLED black", hint: "True black for OLED screens" },
  { id: "auto", label: "Auto", hint: "Follow the device setting" },
];

/**
 * Cards shown in Settings → Appearance.
 *
 * Swatches are rendered from the theme itself (`var(--bg)`, `var(--primary)`,
 * `var(--text-muted)`), never from a duplicated hex list — the card cannot
 * drift away from the theme it selects.
 */
export const THEME_PRESETS: {
  id: ThemePreset;
  name: string;
  desc: string;
  swatches: ("bg" | "primary" | "text-muted")[];
}[] = [
  {
    id: "nightclub",
    name: "Ink",
    desc: "Near-black ink + acid lime (default)",
    swatches: ["bg", "primary", "text-muted"],
  },
  {
    id: "clean",
    name: "Clean",
    desc: "Black, white, and nothing else",
    swatches: ["bg", "primary", "text-muted"],
  },
  {
    id: "midnight",
    name: "Midnight",
    desc: "Cold blue on black",
    swatches: ["bg", "primary", "text-muted"],
  },
  {
    id: "sunset",
    name: "Sunset",
    desc: "Rust and amber, no neon",
    swatches: ["bg", "primary", "text-muted"],
  },
  {
    id: "cyber",
    name: "Cyber",
    desc: "Signal green on deep green",
    swatches: ["bg", "primary", "text-muted"],
  },
  {
    id: "pastel",
    name: "Paper",
    desc: "Warm off-white and clay",
    swatches: ["bg", "primary", "text-muted"],
  },
];

/** `mono` shipped briefly; it is now the Clean preset. */
const LEGACY_THEME_ALIASES: Record<string, ThemePreset> = {
  mono: "clean",
};

export function normalizeThemePreset(value: unknown): ThemePreset {
  if (typeof value !== "string") return "nightclub";
  const aliased = LEGACY_THEME_ALIASES[value] ?? value;
  return THEME_IDS.includes(aliased as ThemePreset) ? (aliased as ThemePreset) : "nightclub";
}

export function normalizeThemeMode(value: unknown): ThemeMode {
  return typeof value === "string" && THEME_MODE_IDS.includes(value as ThemeMode)
    ? (value as ThemeMode)
    : "dark";
}

export function normalizeDensity(value: unknown): Density {
  return value === "compact" ? "compact" : "comfy";
}

export function resolveThemeMode(mode: ThemeMode): ResolvedThemeMode {
  if (mode !== "auto") return mode;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function setMetaThemeColor(color: string) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = color;
}

function setManifest(mode: ResolvedThemeMode) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link) return;
  const href = mode === "light" ? "/manifest-light.webmanifest" : "/manifest.webmanifest";
  if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

function resolvedBackground(): string {
  const computed = getComputedStyle(document.documentElement);
  const value = computed.getPropertyValue("--bg").trim();
  // A token scope that is still settling (or an old browser) should never blank
  // the status bar. The body background is painted from the same theme, so it
  // is the safest concrete fallback.
  return value || computed.backgroundColor || "Canvas";
}

export function applyTheme(
  preset: ThemePreset | string,
  mode: ThemeMode | string,
  density: Density | string,
  reducedMotion: boolean,
) {
  if (typeof document === "undefined") return;
  const nextPreset = normalizeThemePreset(preset);
  const nextMode = normalizeThemeMode(mode);
  const nextDensity = normalizeDensity(density);
  const resolved = resolveThemeMode(nextMode);

  const root = document.documentElement;
  root.dataset.theme = nextPreset;
  root.dataset.mode = resolved;
  root.dataset.modeSetting = nextMode;
  root.dataset.density = nextDensity;
  root.dataset.reducedMotion = reducedMotion ? "true" : "false";

  // Keep native controls, scrollbars and the status bar in step with the app.
  root.style.colorScheme = resolved === "light" ? "light" : "dark";
  setManifest(resolved);
  setMetaThemeColor(resolvedBackground());

  try {
    localStorage.setItem("rizz.theme", nextPreset);
    localStorage.setItem("rizz.mode", nextMode);
    localStorage.setItem("rizz.density", nextDensity);
    localStorage.setItem("rizz.reduced", reducedMotion ? "1" : "0");
  } catch {
    // Private mode / storage quota: appearance still applies for this session.
  }
}

/**
 * Re-applies a theme whenever the device appearance changes while "auto" is
 * selected. Returns an unsubscribe function.
 */
export function watchSystemMode(mode: ThemeMode, onChange: () => void): () => void {
  if (mode !== "auto" || typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia("(prefers-color-scheme: light)");
  const listener = () => onChange();
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
