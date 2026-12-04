# Project Rules

- Use `render-server.mjs` as the standalone Node production launcher for Render, keeping it outside Nitro's server-entry discovery so `vite build` remains compatible with the deployment target.
- Treat a valid group invite as sufficient authorization to join; retain block checks to prevent blocked connections.
- Keep Realm channel discovery and switching in a reusable hub component so the route retains ownership of navigation and room state.
- Enforce feed quality and official-message protection in database triggers so direct client writes cannot bypass moderation; retain removed posts for owner review.
- Store ordered photo URLs alongside the legacy cover URL and share a reusable gallery across post surfaces to preserve old posts.