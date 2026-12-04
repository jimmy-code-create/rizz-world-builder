import { useState } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Check, Loader2, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  THEME_MODES,
  THEME_PRESETS,
  type ResolvedThemeMode,
  type ThemePreset,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * /dev/theme-lab — the only screen that shows every theme at once.
 *
 * It is a development tool: production builds throw notFound() before the
 * component mounts. The preview scopes the real token blocks with
 * `data-theme-preview`, so what you see is the same CSS the app uses.
 */
export const Route = createFileRoute("/dev/theme-lab")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({
    meta: [{ title: "Theme lab · RIZZ" }, { name: "robots", content: "noindex" }],
  }),
  component: ThemeLabPage,
});

const RESOLVED_MODES: ResolvedThemeMode[] = ["light", "dark", "amoled"];

const TOKEN_KEYS = [
  "bg",
  "surface",
  "surface-2",
  "surface-3",
  "border",
  "divider",
  "text",
  "text-muted",
  "text-faint",
  "primary",
  "primary-contrast",
  "accent",
  "danger",
  "success",
  "warning",
] as const;

function Swatch({ token }: { token: string }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="h-8 w-8 shrink-0 rounded-md border border-divider"
        style={{ background: `var(--${token})` }}
        aria-hidden="true"
      />
      <code className="min-w-0 truncate text-[11px] text-muted-foreground">
        --{token}
      </code>
    </div>
  );
}

function ThemePreview({
  theme,
  mode,
}: {
  theme: ThemePreset;
  mode: ResolvedThemeMode;
}) {
  return (
    <div
      data-theme-preview
      data-theme={theme}
      data-mode={mode}
      style={{ colorScheme: mode === "light" ? "light" : "dark" }}
      className="space-y-5 rounded-2xl border border-divider bg-background p-4 text-foreground sm:p-6"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-faint">
            {theme} · {mode}
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Your feed. Your world.
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Semantic tokens, real components, no local overrides.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <Check className="h-3.5 w-3.5" /> Primary
        </span>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-divider bg-surface p-4">
          <h3 className="text-sm font-bold">Buttons & inputs</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" className="h-11">
              <Plus className="h-4 w-4" /> Follow
            </Button>
            <Button size="sm" variant="outline" className="h-11">
              Message
            </Button>
            <Button size="sm" variant="ghost" className="h-11">
              Cancel
            </Button>
            <Button size="sm" variant="destructive" className="h-11">
              Block
            </Button>
            <Button size="sm" className="h-11" disabled>
              <Loader2 className="h-4 w-4 animate-spin" /> Saving
            </Button>
          </div>
          <label className="mt-4 block text-xs font-semibold text-muted-foreground">
            Search
            <span className="mt-1 flex items-center gap-2">
              <Search className="h-4 w-4 text-faint" />
              <Input placeholder="Find a realm" className="h-11" />
            </span>
          </label>
        </section>

        <section className="rounded-xl border border-divider bg-surface-2 p-4">
          <h3 className="text-sm font-bold">States</h3>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-success/15 px-2.5 py-1 text-success">
              Online
            </span>
            <span className="rounded-full bg-warning/15 px-2.5 py-1 text-warning">
              Away
            </span>
            <span className="rounded-full bg-danger/15 px-2.5 py-1 text-danger">
              Blocked
            </span>
            <span className="rounded-full border border-divider bg-surface px-2.5 py-1 text-muted-foreground">
              Neutral
            </span>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-4/5 animate-pulse rounded-full bg-skeleton" />
            <div className="h-3 w-3/5 animate-pulse rounded-full bg-skeleton" />
          </div>
          <p className="mt-3 text-xs text-faint">
            Faint text is for metadata, never body copy.
          </p>
        </section>
      </div>

      <section className="rounded-xl border border-divider bg-surface p-4">
        <h3 className="text-sm font-bold">Tokens</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {TOKEN_KEYS.map((token) => (
            <Swatch key={token} token={token} />
          ))}
        </div>
      </section>

      <div
        data-immersive="true"
        className="space-y-3 rounded-xl border border-media-border/20 bg-media-bg p-4 text-media-text"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-media-text/60">
              Immersive scope
            </p>
            <p className="text-sm font-semibold">Reels, calls, live and games stay dark.</p>
          </div>
          <span className="rounded-full bg-media-text px-3 py-1 text-xs font-bold text-media-bg">
            Live
          </span>
        </div>
        <div className="flex gap-2">
          <span className="rounded-full border border-media-border/30 px-3 py-1 text-xs">
            Media surface
          </span>
          <span className="rounded-full bg-media-surface px-3 py-1 text-xs text-media-text">
            Overlay
          </span>
        </div>
      </div>
    </div>
  );
}

function ThemeLabPage() {
  const [theme, setTheme] = useState<ThemePreset>("clean");
  const [mode, setMode] = useState<ResolvedThemeMode>("dark");

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-faint">
          Development only
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight">Theme lab</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Every theme × mode pair, rendered with the real components and the real
          token blocks. Nothing here writes the saved appearance.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-4">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-xs font-semibold text-muted-foreground">Theme</legend>
          <div className="flex flex-wrap gap-2">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={theme === preset.id}
                onClick={() => setTheme(preset.id)}
                className={cn(
                  "min-h-11 rounded-full border px-3 text-xs font-semibold transition-colors",
                  theme === preset.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-divider bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-muted-foreground">Mode</legend>
          <div className="flex gap-2">
            {THEME_MODES.filter((entry) => entry.id !== "auto").map((entry) => {
              const id = entry.id as ResolvedThemeMode;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                  className={cn(
                    "min-h-11 rounded-full border px-3 text-xs font-semibold transition-colors",
                    mode === id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-divider bg-surface text-muted-foreground hover:text-foreground",
                  )}
                >
                  {entry.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <ThemePreview theme={theme} mode={mode} />

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold tracking-tight">All themes</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setTheme(preset.id)}
              className="overflow-hidden rounded-xl border border-divider bg-surface text-left transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                data-theme-preview
                data-theme={preset.id}
                data-mode={mode}
                className="block bg-background p-3 text-foreground"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{preset.name}</span>
                  <span className="flex gap-1" aria-hidden="true">
                    <span className="h-3 w-3 rounded-full border border-divider bg-background" />
                    <span className="h-3 w-3 rounded-full bg-primary" />
                    <span className="h-3 w-3 rounded-full bg-text-muted" />
                  </span>
                </span>
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  {preset.desc}
                </span>
                <span className="mt-3 block rounded-md border border-divider bg-surface-2 p-2">
                  <span className="block h-2 w-3/4 rounded-full bg-foreground/30" />
                  <span className="mt-1.5 block h-2 w-1/2 rounded-full bg-foreground/15" />
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
