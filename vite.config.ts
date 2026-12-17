// @lovable.dev/vite-tanstack-config already includes TanStack Start, React,
// Tailwind, tsconfig paths, VITE_* env injection, and the "@" alias.
// Rizz deploys as a Cloudflare Worker through Nitro's cloudflare-module preset.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Redirect TanStack Start's bundled server entry to src/server.ts (the SSR
// error wrapper and security headers). Nitro builds the Worker from it into
// .output/server/index.mjs and copies public assets to .output/public.
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: {
    preset: "cloudflare-module",
    cloudflare: {
      nodeCompat: true,
      deployConfig: true,
    },
  },
  vite: {
    server: {
      allowedHosts: true,
      watch: {
        ignored: ["**/.cache/**"],
      },
    },
    preview: {
      allowedHosts: true,
    },
  },
});
