import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import {
  applyTheme,
  normalizeThemePreset,
  normalizeThemeMode,
  normalizeDensity,
  watchSystemMode,
  type ThemePreset,
  type ThemeMode,
  type Density,
} from "@/lib/theme";
import { applyPrefs, loadPrefs } from "@/lib/prefs";

function stored(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();

  useEffect(() => {
    // Text size and emoji scale apply to every screen, not only after someone
    // opens Settings. Appearance is applied in the same pass so the first
    // hydrated frame agrees with the pre-paint script.
    applyPrefs(loadPrefs());

    const preset: ThemePreset = normalizeThemePreset(
      profile?.theme_preset ?? stored("rizz.theme"),
    );
    const mode: ThemeMode = normalizeThemeMode(profile?.theme_mode ?? stored("rizz.mode"));
    const density: Density = normalizeDensity(profile?.ui_density ?? stored("rizz.density"));
    const reduced =
      profile?.reduced_motion ?? stored("rizz.reduced") === "1";

    const apply = () => applyTheme(preset, mode, density, reduced);
    apply();

    // "Auto" is a live setting, not a one-shot read at mount. A phone that
    // switches to dark at sunset updates without a reload.
    return watchSystemMode(mode, apply);
  }, [
    profile?.theme_preset,
    profile?.theme_mode,
    profile?.ui_density,
    profile?.reduced_motion,
  ]);

  return <>{children}</>;
}
