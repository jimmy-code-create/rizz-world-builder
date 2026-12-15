import { ShieldCheck } from "lucide-react";
import { turnstileEnabled } from "@/lib/turnstile";

/**
 * "Secured by Cloudflare" note for the login and sign-up screens.
 *
 * It only says Cloudflare when the Turnstile bot check is actually on
 * (VITE_TURNSTILE_SITE_KEY is set and Supabase bot protection is on).
 * When it is off, the note says nothing, so the page never makes a
 * promise the app cannot keep.
 */
export function SecuredByCloudflare() {
  if (!turnstileEnabled) return null;
  return (
    <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        Secured by{" "}
        <a
          href="https://www.cloudflare.com"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground underline-offset-2 hover:underline"
        >
          Cloudflare
        </a>
      </span>
    </p>
  );
}
