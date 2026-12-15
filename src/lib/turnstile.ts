/**
 * Cloudflare Turnstile (bot check) configuration.
 *
 * Free and invisible for most people. It only shows a small check when
 * Cloudflare thinks a visit looks like a bot.
 *
 * Setup (one time, in your dashboards — no code change needed after):
 * 1. Cloudflare dashboard → Turnstile → Add widget for your site domain.
 *    Copy the site key into VITE_TURNSTILE_SITE_KEY (public, safe in browser).
 * 2. Supabase dashboard → Authentication → Bot protection: turn ON
 *    Cloudflare Turnstile, paste the site key AND the secret key there.
 *    Supabase then checks every token this app sends.
 *
 * When VITE_TURNSTILE_SITE_KEY is empty the widget renders nothing and the
 * email forms work exactly as before, so the app can never lock people out
 * just because the keys are not set yet.
 */
export const TURNSTILE_SITE_KEY: string =
  import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";

export const turnstileEnabled = TURNSTILE_SITE_KEY.trim().length > 0;
