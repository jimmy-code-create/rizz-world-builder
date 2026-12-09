import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  Bell,
  ChevronLeft,
  Crown,
  ChevronRight,
  Palette,
  Shield,
  Sliders,
  UserCog,
  UserRound,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { applyPrefs, loadPrefs } from "@/lib/prefs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PresenceSheet } from "@/components/presence/PresenceSheet";
import { AvatarWithStatus, CustomStatusLine } from "@/components/presence/StatusDot";
import { statusLabel, useSelfPresence } from "@/lib/presence";
import { getBanner } from "@/lib/banner";

export const Route = createFileRoute("/_app/settings/")({
  head: () => ({ meta: [{ title: "Settings · RIZZ" }] }),
  component: SettingsHubPage,
});

type SettingsSection = {
  to:
    | "/settings/profile"
    | "/settings/appearance"
    | "/settings/notifications"
    | "/settings/preferences"
    | "/settings/voice"
    | "/settings/blocked"
    | "/settings/account"
    | "/purify";
  label: string;
  description: string;
  icon: LucideIcon;
  soon?: boolean;
};

function SettingsHubPage() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const nav = useNavigate();
  const [statusOpen, setStatusOpen] = useState(false);
  const presence = useSelfPresence();

  // Built per render (not module scope) so labels follow the live language.
  // Grouped Discord-style: User settings / App settings / Privacy & safety.
  const GROUPS: Array<{ heading: string; items: SettingsSection[] }> = [
    {
      heading: "User settings",
      items: [
        {
          to: "/settings/profile",
          label: t("profile"),
          description: t("settings_profile_desc"),
          icon: UserRound,
        },
        {
          to: "/purify",
          label: "Purify",
          description: "$1 / month · gradients, banner photos, GIFs",
          icon: Crown,
        },
      ],
    },
    {
      heading: "App settings",
      items: [
        {
          to: "/settings/appearance",
          label: t("appearance"),
          description: t("settings_appearance_desc"),
          icon: Palette,
        },
        {
          to: "/settings/notifications",
          label: t("notifications"),
          description: t("settings_notifications_desc"),
          icon: Bell,
        },
        {
          to: "/settings/voice",
          label: t("settings_voice_label"),
          description: t("settings_voice_desc"),
          icon: Volume2,
        },
        {
          to: "/settings/preferences",
          label: t("preferences"),
          description: t("settings_preferences_desc"),
          icon: Sliders,
        },
      ],
    },
    {
      heading: "Privacy & safety",
      items: [
        {
          to: "/settings/blocked",
          label: t("settings_blocked_label"),
          description: t("settings_blocked_desc"),
          icon: Shield,
        },
        {
          to: "/settings/account",
          label: t("settings_account_label"),
          description: t("settings_account_desc"),
          icon: UserCog,
        },
      ],
    },
  ];

  useEffect(() => {
    applyPrefs(loadPrefs());
  }, []);

  if (!profile) return null;
  const initial = (profile.display_name || profile.username || "?").charAt(0).toUpperCase();

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 pb-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Back"
          onClick={() => {
            if (typeof window !== "undefined" && window.history.length > 1) window.history.back();
            else nav({ to: "/feed" });
          }}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-divider bg-foreground/[0.03] text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h1 className="font-display text-xl sm:text-2xl font-bold">{t("settings")}</h1>
      </div>

      <Link
        to="/settings/profile"
        className="group block overflow-hidden rounded-3xl border border-divider bg-surface-2 shadow-sm transition-colors hover:border-primary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span
          aria-hidden="true"
          className="block h-16 w-full"
          style={{
            background: getBanner(profile).background,
          }}
        />
        <span className="flex items-center gap-3 px-4 pb-3.5">
          <span className="-mt-7 shrink-0">
            <Avatar className="h-14 w-14 ring-[3px] ring-background">
              <AvatarImage src={profile.avatar_url ?? undefined} />
              <AvatarFallback className="bg-primary text-lg font-extrabold text-primary-foreground">
                {initial}
              </AvatarFallback>
            </Avatar>
          </span>
          <span className="min-w-0 flex-1 pt-1">
            <span className="block truncate text-[15px] font-extrabold text-foreground">
              {profile.display_name || profile.username}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              @{profile.username}
            </span>
          </span>
          <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-primary px-3.5 text-[12px] font-extrabold text-primary-foreground shadow-sm transition-transform group-active:scale-95">
            Edit profile
          </span>
        </span>
      </Link>

      <Link
        to="/cat-studio"
        className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-divider glass px-4 py-2.5 transition-colors hover:bg-foreground/5"
      >
        <span className="grid h-10 w-10 place-items-center rounded-[14px] border border-primary/30 bg-primary/10 text-[15px]">
          🐈
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Create Avatar</span>
          <span className="block truncate text-xs text-muted-foreground">
            Make your look, and the pet that stands beside you
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>

      <button
        type="button"
        onClick={() => setStatusOpen(true)}
        className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-divider glass px-4 py-2.5 text-left transition-colors hover:bg-foreground/5"
      >
        <AvatarWithStatus status={presence.status} dotSize={11}>
          <Avatar className="h-10 w-10">
            <AvatarImage src={profile.avatar_url ?? undefined} />
            <AvatarFallback className="bg-primary text-primary-foreground text-sm font-bold">
              {initial}
            </AvatarFallback>
          </Avatar>
        </AvatarWithStatus>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t("status")}</span>
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <span className="shrink-0">{statusLabel(presence.status)}</span>
            {presence.customStatus && (
              <CustomStatusLine status={presence.customStatus} className="min-w-0" />
            )}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      {GROUPS.map((group) => (
        <div key={group.heading}>
          <h2 className="px-1 pb-1.5 pt-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
            {group.heading}
          </h2>
          <nav className="overflow-hidden rounded-2xl border border-divider glass">
            {group.items.map((section, index) => (
              <Link
                key={section.to}
                to={section.to}
                className={`flex min-h-[56px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-foreground/5 ${
                  index > 0 ? "border-t border-divider" : ""
                }`}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.06] text-primary">
                  <section.icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold leading-tight">
                    {section.label}
                    {section.soon && (
                      <span className="rounded-full border border-primary px-1.5 py-0.5 text-[9px] font-bold leading-none text-primary">
                        {t("soon")}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {section.description}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </nav>
        </div>
      ))}

      <PresenceSheet open={statusOpen} onOpenChange={setStatusOpen} />
    </div>
  );
}
