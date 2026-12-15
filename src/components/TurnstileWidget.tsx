import { useEffect, useRef } from "react";
import { TURNSTILE_SITE_KEY, turnstileEnabled } from "@/lib/turnstile";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
      theme?: string;
    },
  ) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error("Turnstile did not load."));
      };
      script.onerror = () => reject(new Error("Turnstile did not load."));
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * The Cloudflare bot check box. Renders nothing when no site key is set.
 * Bump the React `key` from the parent to reset it after a failed attempt
 * (each token can only be used once).
 */
export function TurnstileWidget({
  onToken,
  onExpire,
  onError,
}: {
  onToken: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!turnstileEnabled) return;
    let cancelled = false;
    let widgetId: string | null = null;

    void loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !hostRef.current) return;
        widgetId = turnstile.render(hostRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: "auto",
          callback: onToken,
          "expired-callback": onExpire,
          "error-callback": onError,
        });
      })
      .catch(() => onError?.());

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // Widget already gone; nothing to clean up.
        }
      }
    };
    // Callbacks are stable enough for this one-shot widget lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!turnstileEnabled) return null;
  return (
    <div
      ref={hostRef}
      className="min-h-[65px] rounded-[8px] border border-divider bg-secondary/60 px-3 py-2"
      aria-label="Bot check"
    />
  );
}
