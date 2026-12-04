import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Check, Palette } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  THEME_MODES,
  THEME_PRESETS,
  applyTheme,
  normalizeDensity,
  normalizeThemeMode,
  normalizeThemePreset,
  type ThemePreset,
  type ThemeMode,
  type Density,
} from "@/lib/theme";
import { SettingsCard, SettingsSubPage } from "@/components/settings/SettingsSubPage";

export const Route = createFileRoute("/_app/settings/appearance")({
  head: () => ({ meta: [{ title: "Appearance · Settings · RIZZ" }] }),
  component: AppearanceSettingsPage,
});

const OPTION_BASE =
  "relative w-full min-h-11 rounded-[10px] border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50";
const OPTION_SELECTED = "border-primary bg-primary text-primary-contrast";
const OPTION_IDLE =
  "border-divider bg-surface text-foreground hover:border-divider hover:bg-surface-2";

function useDeviceLight() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const update = () => setLight(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return light;
}

function AppearanceSettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useI18n();
  const deviceLight = useDeviceLight();
  const [preset, setPreset] = useState<ThemePreset>(() =>
    normalizeThemePreset(profile?.theme_preset),
  );
  const [mode, setMode] = useState<ThemeMode>(() => normalizeThemeMode(profile?.theme_mode));
  const [density, setDensity] = useState<Density>(() => normalizeDensity(profile?.ui_density));
  const [reduced, setReduced] = useState<boolean>(!!profile?.reduced_motion);
  /* A picker that changes something local confirms it right here, next to the
     control — no toast at the bottom of the window. */
  const [savedAt, setSavedAt] = useState(0);

  useEffect(() => {
    if (!savedAt) return;
    const timer = window.setTimeout(() => setSavedAt(0), 2000);
    return () => window.clearTimeout(timer);
  }, [savedAt]);

  useEffect(() => {
    if (!profile) return;
    setPreset(normalizeThemePreset(profile.theme_preset));
    setMode(normalizeThemeMode(profile.theme_mode));
    setDensity(normalizeDensity(profile.ui_density));
    setReduced(!!profile.reduced_motion);
  }, [profile]);

  async function saveAppearance(next: {
    preset?: ThemePreset;
    mode?: ThemeMode;
    density?: Density;
    reduced?: boolean;
  }) {
    const newPreset = next.preset ?? preset;
    const newMode = next.mode ?? mode;
    const newDensity = next.density ?? density;
    const newReduced = next.reduced ?? reduced;
    if (next.preset) setPreset(newPreset);
    if (next.mode) setMode(newMode);
    if (next.density) setDensity(newDensity);
    if (next.reduced !== undefined) setReduced(newReduced);
    applyTheme(newPreset, newMode, newDensity, newReduced);
    if (!user) return;
    await supabase
      .from("profiles")
      .update({
        theme_preset: newPreset,
        theme_mode: newMode,
        ui_density: newDensity,
        reduced_motion: newReduced,
      } as any)
      .eq("id", user.id);
    await refreshProfile();
    setSavedAt(Date.now());
  }

  if (!profile) return null;

  const resolvedMode: "light" | "dark" | "amoled" =
    mode === "auto" ? (deviceLight ? "light" : "dark") : mode;

  return (
    <SettingsSubPage
      title="Appearance"
      description="Tune the vibe, brightness and layout."
      icon={<Palette className="h-5 w-5" />}
    >
      <SettingsCard className="space-y-5">
        {/* The top gap now earns its space: a live mini-preview of the exact
            theme × mode × density that is selected below. It repaints as soon
            as a card is tapped, and the saved receipt sits in its header. */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
            Preview
          </span>
          <span aria-live="polite" className="min-h-5 text-[11px] font-medium">
            {savedAt ? (
              <span role="status" className="inline-flex items-center gap-1 text-success">
                <Check className="h-3 w-3" aria-hidden /> {t("appearance_saved")}
              </span>
            ) : null}
          </span>
        </div>

        <ThemePreview preset={preset} mode={resolvedMode} density={density} />

        <div>
          <Label id="theme-label" className="mb-2 block text-xs text-muted-foreground">
            {t("appearance_theme")}
          </Label>
          <div role="group" aria-labelledby="theme-label" className="grid grid-cols-2 gap-2">
            {THEME_PRESETS.map((theme) => {
              const active = preset === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void saveAppearance({ preset: theme.id })}
                  className={`${OPTION_BASE} ${active ? OPTION_SELECTED : OPTION_IDLE}`}
                >
                  <span
                    className="mb-2 flex gap-1"
                    data-theme-preview
                    data-theme={theme.id}
                    data-mode={resolvedMode}
                  >
                    {theme.swatches.map((swatch) => (
                      <span
                        key={swatch}
                        aria-hidden
                        className="h-5 w-5 rounded-full border border-divider ring-1 ring-border/60"
                        style={{ background: `var(--${swatch})` }}
                      />
                    ))}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{theme.name}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                  </span>
                  <span
                    className={`block text-[10px] ${active ? "text-primary-contrast/75" : "text-muted-foreground"}`}
                  >
                    {theme.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label id="mode-label" className="mb-2 block text-xs text-muted-foreground">
            {t("appearance_mode")}
          </Label>
          {/* Four modes, not three: AMOLED black is what OLED phones ask for, and
              it is the mode the forum, chat and feed all answer to. */}
          <div role="group" aria-labelledby="mode-label" className="grid grid-cols-2 gap-2">
            {THEME_MODES.map((option) => {
              const active = mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => void saveAppearance({ mode: option.id })}
                  aria-pressed={active}
                  className={`${OPTION_BASE} flex items-center justify-between gap-2 ${active ? OPTION_SELECTED : OPTION_IDLE}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{option.label}</span>
                    <span
                      className={`block truncate text-[10px] font-normal ${active ? "text-primary-contrast/75" : "text-muted-foreground"}`}
                    >
                      {option.hint}
                    </span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label id="density-label" className="mb-2 block text-xs text-muted-foreground">
            {t("appearance_density")}
          </Label>
          <div role="group" aria-labelledby="density-label" className="flex gap-2">
            {(["comfy", "compact"] as Density[]).map((option) => {
              const active = density === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void saveAppearance({ density: option })}
                  className={`${OPTION_BASE} flex-1 ${active ? OPTION_SELECTED : OPTION_IDLE}`}
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-medium">
                    {option === "comfy" ? t("density_comfy") : t("density_compact")}
                    {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <Label className="text-sm font-medium">{t("appearance_reduced_motion")}</Label>
            <p className="text-[11px] text-muted-foreground">{t("appearance_reduced_motion_desc")}</p>
          </div>
          <Switch checked={reduced} onCheckedChange={(v) => void saveAppearance({ reduced: v })} />
        </div>
      </SettingsCard>
    </SettingsSubPage>
  );
}

/**
 * Miniature of the product, not a colour chip. It is scoped with its own
 * data-theme/data-mode, so every card can preview a theme without touching the
 * page around it. The tokens that paint it are the same ones the real feed,
 * chat and profile use.
 */
function ThemePreview({
  preset,
  mode,
  density,
}: {
  preset: ThemePreset;
  mode: "light" | "dark" | "amoled";
  density: Density;
}) {
  const tight = density === "compact";
  return (
    <div
      data-theme-preview
      data-theme={preset}
      data-mode={mode}
      data-density={density}
      className="rounded-2xl border border-divider bg-surface p-3"
    >
      <div className="overflow-hidden rounded-xl border border-divider bg-background text-foreground">
        <div className="flex items-center justify-between border-b border-divider px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-contrast">
              R
            </span>
            <span className="text-[11px] font-semibold">your feed</span>
          </div>
          <span className="rounded-full bg-surface-2 px-2 py-1 text-[9px] font-semibold text-muted-foreground">
            Live
          </span>
        </div>
        <div className={tight ? "space-y-2 p-2.5" : "space-y-3 p-3.5"}>
          <div className="rounded-lg border border-divider bg-surface p-3">
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-surface-2" aria-hidden />
              <span className="h-2 w-20 rounded-full bg-foreground/80" aria-hidden />
              <span className="ml-auto h-2 w-8 rounded-full bg-foreground/20" aria-hidden />
            </div>
            <div className="mt-2.5 space-y-1.5">
              <span className="block h-2 w-full rounded-full bg-foreground/25" aria-hidden />
              <span className="block h-2 w-3/5 rounded-full bg-foreground/15" aria-hidden />
            </div>
            <div className="mt-3 flex gap-1.5">
              <span className="h-6 w-12 rounded-full border border-divider" aria-hidden />
              <span className="h-6 w-12 rounded-full border border-divider" aria-hidden />
            </div>
          </div>
          <div className={tight ? "flex gap-2" : "flex gap-2.5"}>
            <span className="inline-flex min-h-8 flex-1 items-center justify-center rounded-full bg-primary px-3 text-[10px] font-bold text-primary-contrast">
              Post
            </span>
            <span className="inline-flex min-h-8 flex-1 items-center justify-center rounded-full border border-divider px-3 text-[10px] font-semibold">
              Message
            </span>
          </div>
          <div className="flex items-center gap-2 text-[9px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
            <span>3 friends online</span>
            <span className="ml-auto text-faint">now</span>
          </div>
        </div>
      </div>
    </div>
  );
}
