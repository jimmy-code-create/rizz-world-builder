import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

export type SocialProvider = "google" | "discord";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.3v3.1A12 12 0 0 0 12 24"
      />
      <path
        fill="#FBBC05"
        d="M5.4 14.4A7.2 7.2 0 0 1 5 12c0-.8.1-1.6.4-2.4V6.5H1.3a12 12 0 0 0 0 11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.7c1.8 0 3 .8 3.7 1.4l2.7-2.6A11.9 11.9 0 0 0 12 0 12 12 0 0 0 1.3 6.5l4.1 3.1C6.3 6.8 8.9 4.7 12 4.7"
      />
    </svg>
  );
}

function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.2.5a18 18 0 0 1 1.9 1A15.6 15.6 0 0 0 12 3.5c-1.7 0-3.4.3-5 .9a18 18 0 0 1 1.9-1L8.6 3a19.8 19.8 0 0 0-4.9 1.5A20.4 20.4 0 0 0 .2 18.1a19.9 19.9 0 0 0 6 3l.5-.7a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 13.6 0l.5.4a12.9 12.9 0 0 1-2 1l.5.7a19.8 19.8 0 0 0 6-3 20.3 20.3 0 0 0-3.5-13.7M8 15.3c-1.2 0-2.1-1.1-2.1-2.4S6.8 10.5 8 10.5s2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4m8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4" />
    </svg>
  );
}

const PROVIDERS: {
  id: SocialProvider;
  label: string;
  pendingLabel: string;
  Icon: typeof GoogleIcon;
}[] = [
  { id: "google", label: "Continue with Google", pendingLabel: "Opening Google…", Icon: GoogleIcon },
  { id: "discord", label: "Continue with Discord", pendingLabel: "Opening Discord…", Icon: DiscordIcon },
];

/**
 * "Continue with Google / Discord" through Supabase OAuth.
 *
 * One-time setup lives in the Supabase dashboard (Authentication →
 * Providers): turn on Google and Discord and paste each provider's client
 * ID + secret there, and add your site URL to the redirect URLs. Until a
 * provider is turned on, its button shows a plain error instead of breaking
 * the email form below it.
 */
export function SocialAuthButtons({
  onError,
  disabled,
}: {
  onError?: (message: string) => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState<SocialProvider | null>(null);

  const start = async (provider: SocialProvider) => {
    setBusy(provider);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        // Come back to the same auth screen; AuthProvider picks the session
        // up and the page sends the person on (tour, claim a @, or feed).
        redirectTo: `${window.location.origin}${window.location.pathname}`,
      },
    });
    setBusy(null);
    if (error) {
      const message =
        provider === "google"
          ? "Google sign-in is not set up yet. Use email below."
          : "Discord sign-in is not set up yet. Use email below.";
      onError?.(message);
      toast.error(message);
    }
  };

  return (
    <div className="space-y-2.5">
      {PROVIDERS.map(({ id, label, pendingLabel, Icon }) => (
        <Button
          key={id}
          type="button"
          variant="outline"
          disabled={disabled || busy !== null}
          onClick={() => void start(id)}
          className="h-11 w-full gap-2.5 rounded-[6px] border-divider bg-secondary font-semibold"
        >
          <Icon />
          {busy === id ? pendingLabel : label}
        </Button>
      ))}
      <div className="flex items-center gap-3 py-1" aria-hidden="true">
        <span className="h-px flex-1 bg-divider" />
        <span className="text-xs text-muted-foreground">or with email</span>
        <span className="h-px flex-1 bg-divider" />
      </div>
    </div>
  );
}
