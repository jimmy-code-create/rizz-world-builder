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
  // Full official Discord mark. The old 24x24 path was a cropped copy, so
  // the sides of the logo were cut off. This viewBox fits the whole mark.
  return (
    <svg viewBox="0 0 127.14 96.36" className="h-5 w-6 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,67.07,96.31a70.93,70.93,0,0,0,6.56-10.1,68.24,68.24,0,0,1-10.39-5c.87-.71,1.7-1.46,2.51-2.26a75.39,75.39,0,0,0,55.17,0c.81.8,1.64,1.55,2.51,2.26a68.63,68.63,0,0,1-10.4,5,70.92,70.92,0,0,0,6.56,10.1,105.65,105.65,0,0,0,66.53-16.1h0C129.75,56.6,125.24,32.64,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.31,60,73.31,53s5-12.74,11.43-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z" />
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
