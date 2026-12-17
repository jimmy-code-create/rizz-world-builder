---
name: Deployment topology
description: User-stated hosting split for the RIZZ project.
---

The user moved the Rizz app to Cloudflare Workers. The backend stays on Supabase/Lovable Cloud. The old Render service is suspended and its config was removed.

**Why:** The user asked to shift hosting completely to Cloudflare. `npm run deploy` builds the Nitro `cloudflare-module` bundle into `.output/` and deploys it with Wrangler.

**How to apply:** Keep frontend and Worker server code in this app. Configure runtime values in `wrangler.jsonc` `vars` (public) and Worker secrets (`npx wrangler secret put ...` or the Cloudflare dashboard). Treat Supabase schema, data, and service secrets as separate backend work; never ask the user to paste credentials into chat.

**Groq on Workers:** Groq blocks direct requests from Cloudflare edge IPs, so production calls go through Cloudflare AI Gateway (gateway `rizzapp`). `GROQ_API_BASE_URL` is a public var in `wrangler.jsonc`; `CF_AIG_TOKEN` is a Worker secret with AI Gateway Run permission. All Groq callers use `src/lib/groq-api.ts`.

**Render env migration:** All 20 environment variables from the old Render `rizzapp` service are on the Cloudflare Worker `rizzapp` (13 plain vars, 7 secrets). The Render `SUPABASE_SERVICE_ROLE_KEY` was migrated as-is but is invalid for the current Supabase project (`oyqhpymegaepqkicbahb`) because it was issued for old ref `fjjiqlgoaygjorjdoson`; replace it with the current project's service role key. Worker secrets: `GROQ_API_KEY`, `CF_AIG_TOKEN`, `HF_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `GEMINI_API_KEY`, `OWNER_PANEL_PASSWORD`.
