/**
 * Groq request helpers.
 *
 * On Cloudflare Workers, Groq blocks direct requests from edge IPs, so
 * production points GROQ_API_BASE_URL at Cloudflare AI Gateway and sends an
 * AI Gateway token in `cf-aig-authorization`. Local dev and tests keep calling
 * Groq directly unless those env vars are set.
 */
const DEFAULT_GROQ_API_URL = "https://api.groq.com/openai/v1";

export function groqApiUrl(path: string): string {
  const base = (process.env.GROQ_API_BASE_URL?.trim() || DEFAULT_GROQ_API_URL).replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function groqHeaders(apiKey: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extra,
    Authorization: `Bearer ${apiKey}`,
  };
  const gatewayAuth = process.env.CF_AIG_TOKEN?.trim();
  if (gatewayAuth) headers["cf-aig-authorization"] = `Bearer ${gatewayAuth}`;
  return headers;
}
