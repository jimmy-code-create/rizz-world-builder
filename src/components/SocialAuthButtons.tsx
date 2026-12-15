import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

export type SocialProvider = "google";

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

const PROVIDERS: {
  id: SocialProvider;
  label: string;
  pendingLabel: string;
  Icon: typeof GoogleIcon;
}[] = [
  { id: "google", label: "Continue with Google", pendingLabel: "Opening Google…", Icon: GoogleIcon },
];

/**
 * "Continue with Google" through Supabase OAuth.
 *
 * One-time setup lives in the Supabase dashboard (Authentication →
 * Providers): turn on Google and paste its client ID + secret there,
 * and add your site URL to the redirect URLs. Until Google is turned
 * on, the button shows a plain error instead of breaking the email
 * form below it.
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
                // Always come back to /login on this app (e.g. https://rizzapp.onrender.com/login).
        // The login page picks the session up and sends the person on
        // (tour, claim a @, or feed), whether they clicked Google on
        // /login or /signup.
        redirectTo: `${window.location.origin}/login`,
      },
    });
    setBusy(null);
    if (error) {
      const message = "Google sign-in is not set up yet. Use email below.";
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
