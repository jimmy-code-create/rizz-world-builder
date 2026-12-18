import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  ScrollRestoration,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { MotionConfig } from "framer-motion";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/lib/auth";
import { Toaster } from "@/components/ui/sonner";
import { ReactorPeekProvider } from "@/components/reactions/ReactorPeek";
import { RizzCat } from "@/components/RizzCat";
import { AppLoader } from "@/components/AppLoader";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { VoiceCallProvider } from "@/components/voice/VoiceCallProvider";
import { GameOverlayHost } from "@/components/voice/GameOverlay";
import { GiftOverlayPlayer } from "@/components/gifts/GiftOverlayPlayer";
import { isQuickReturn, markAppActive } from "@/lib/app-activity";

function NotFoundComponent() {
  useEffect(() => {
    if (window.location.pathname === "/index" || window.location.pathname === "/index/") {
      window.location.replace("/");
    }
  }, []);

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-md text-center">
        <RizzCat mood="searching" size={132} className="mx-auto mb-1" />
        <h1 className="text-5xl font-bold text-foreground">404</h1>
        <h2 className="mt-3 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error("Uncaught application error:", error);
  const router = useRouter();
  const errorMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof (error as any)?.message === "string"
          ? (error as any).message
          : "";

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-8 bg-background">
      <div className="max-w-md w-full text-center">
        <RizzCat mood="searching" size={96} className="mx-auto mb-3" />
        <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {errorMessage || "Something went wrong on our end. You can try refreshing or head back home."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Try again
          </button>
          <a
            href="/feed"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-divider bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Go to feed
          </a>
          <a
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-divider bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        // `viewport-fit=cover` turns on the safe-area insets the chat bars,
        // composers and sheets already read, and `interactive-widget=
        // resizes-content` makes Android Chrome resize the layout viewport when
        // the keyboard opens. Without it the app kept its full height, the
        // browser scrolled it to reveal the focused input, and a DM ended up
        // with clipped media up top and a black void under the composer.
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: "RIZZ — Your feed. Your server. Your world." },
      { name: "description", content: "RIZZ is the social app for Gen Z creators: live feeds, realms, voice rooms, drops and badges. Post, chat and build your world in real time." },
      { name: "google-site-verification", content: "Qo3UlzmrXku0PoMCwb7XmNvNccBK04bs9krIT-qONcU" },
      { name: "author", content: "RIZZ" },
      { name: "keywords", content: "RIZZ, rizzup, Gen Z social app, realms, voice rooms, chat stories, reels, creators, social network" },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { name: "application-name", content: "RIZZ" },
      // Updated before paint and on every theme change by applyTheme().
      { name: "theme-color", content: "#8B3DFF" },
      { property: "og:title", content: "RIZZ — Your feed. Your server. Your world." },
      { property: "og:description", content: "RIZZ is the social app for Gen Z creators: live feeds, realms, voice rooms, drops and badges. Post, chat and build your world in real time." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://rizzup.space/" },
      { property: "og:image", content: "https://rizzup.space/og-embed-v3.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "RIZZ — Your feed. Your server. Your world." },
      { property: "og:locale", content: "en_US" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "RIZZ — Your feed. Your server. Your world." },
      { name: "twitter:description", content: "RIZZ is the social app for Gen Z creators: live feeds, realms, voice rooms, drops and badges. Post, chat and build your world in real time." },
      { name: "twitter:image", content: "https://rizzup.space/og-embed-v3.jpg" },
      { name: "twitter:image:alt", content: "RIZZ — Your feed. Your server. Your world." },
      { property: "og:site_name", content: "RIZZ" },
      { name: "twitter:site", content: "@rizzup" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "icon", type: "image/svg+xml", href: "/brand/rizz-cat-logo.svg" },
      { rel: "apple-touch-icon", href: "/brand/rizz-cat-logo.svg" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      // Every Fluent emoji is a separate SVG on jsDelivr. Without a warm
      // connection each first glyph paid its own DNS + TLS round trip, which is
      // the pause before reactions and message emoji appeared.
      { rel: "preconnect", href: "https://cdn.jsdelivr.net", crossOrigin: "anonymous" },
      {
        // Display: Bricolage Grotesque (editorial, a bit odd on purpose).
        // Text: Instrument Sans. Neither is a default AI-landing-page face.
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Manrope:wght@400;600;800&family=JetBrains+Mono:wght@400;600&family=Nunito:wght@600;800&family=Instrument+Sans:wght@400;500;600;700&family=DM+Sans:wght@400;500;700&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "Organization", name: "RIZZ", url: "https://rizzup.space", logo: "https://rizzup.space/brand/rizz-cat-logo.svg" },
            { "@type": "WebSite", name: "RIZZ", url: "https://rizzup.space" },
          ],
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  pendingComponent: () => <AppLoader />,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        {/**
         * Blocking pre-paint theme resolution. It runs after the stylesheet link
         * emitted by HeadContent and before <body> is parsed, so the shell,
         * splash and status bar are already in the selected theme on the first
         * frame. The theme effect in ThemeProvider repeats this after hydration
         * (and validates DB values); the attributes it writes live on <html>,
         * which React does not own, so there is no hydration mismatch.
         */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
          (function () {
            var root = document.documentElement;
            function safeGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
            var theme = safeGet("rizz.theme") || "nightclub";
            if (theme === "mono") theme = "clean";
            var modeSetting = safeGet("rizz.mode") || "dark";
            var density = safeGet("rizz.density") || "comfy";
            var reduced = safeGet("rizz.reduced") === "1";
            var light = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
            var mode = modeSetting === "auto" ? (light ? "light" : "dark") : modeSetting;
            function setMeta() {
              var meta = document.querySelector('meta[name="theme-color"]');
              if (!meta) return;
              var value = getComputedStyle(root).getPropertyValue("--bg").trim();
              if (value) meta.setAttribute("content", value);
            }
            function setManifest() {
              var link = document.querySelector('link[rel="manifest"]');
              if (link) link.setAttribute("href", mode === "light" ? "/manifest-light.webmanifest" : "/manifest.webmanifest");
            }
            function paint() {
              root.dataset.theme = theme;
              root.dataset.mode = mode;
              root.dataset.modeSetting = modeSetting;
              root.dataset.density = density;
              root.dataset.reducedMotion = reduced ? "true" : "false";
              root.style.colorScheme = mode === "light" ? "light" : "dark";
              // Pin the first-frame splash to the resolved tokens. The splash is
              // parsed before React and before any client theme effect, so it
              // cannot rely on a later token lookup.
              var styles = getComputedStyle(root);
              var boot = {
                "--boot-bg": styles.getPropertyValue("--bg").trim(),
                "--boot-text": styles.getPropertyValue("--text").trim(),
                "--boot-muted": styles.getPropertyValue("--text-muted").trim(),
                "--boot-accent": styles.getPropertyValue("--accent").trim()
              };
              for (var key in boot) {
                if (boot[key]) root.style.setProperty(key, boot[key]);
              }
              setManifest();
              setMeta();
            }
            paint();
            if (modeSetting === "auto" && window.matchMedia) {
              try {
                window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", function (event) {
                  mode = event.matches ? "light" : "dark";
                  paint();
                });
              } catch (e) {}
            }
          })();
        `,
          }}
        />
        {/**
         * Before the splash is parsed, decide whether this load is a quick
         * return (under ten minutes away) and hide it. The stamp is refreshed
         * while the app is visible, when the tab goes away, and on unload, so
         * the next cold start knows how long the app was actually gone. Keep
         * the key and the ten-minute window in sync with `app-activity.ts`.
         */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
          (function () {
            var KEY = "rizz.last-active-at";
            var AWAY_MS = 10 * 60 * 1000;
            try {
              var last = Number(window.localStorage.getItem(KEY) || 0);
              if (last > 0 && Date.now() - last < AWAY_MS) {
                document.documentElement.setAttribute("data-boot", "quick");
              }
            } catch (e) {}
            function stamp() {
              try { window.localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
            }
            document.addEventListener("visibilitychange", function () {
              if (document.visibilityState === "hidden") stamp();
            });
            window.addEventListener("pagehide", stamp);
            window.setInterval(function () {
              if (document.visibilityState !== "hidden") stamp();
            }, 60 * 1000);
          })();
        `,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `
          #boot-splash {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            background: var(--boot-bg, Canvas);
            color: var(--boot-text, CanvasText);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            transition: opacity 0.25s ease-out;
            user-select: none;
            -webkit-user-select: none;
          }
          @keyframes boot-bar-slide {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(300%); }
          }
          .boot-bar-fill {
            animation: boot-bar-slide 1.2s ease-in-out infinite;
          }
          /* A quick return skips the branded loader; the app paints as soon
             as the shell is ready. */
          html[data-boot="quick"] #boot-splash {
            display: none;
          }
        `,
          }}
        />
      </head>
      <body>
        <div id="boot-splash" role="status" aria-live="polite">
          <img src="/brand/rizz-cat-logo.svg" alt="" aria-hidden width="48" height="48" style={{ objectFit: "contain" }} />
          <div aria-hidden style={{ marginTop: "16px", width: "128px", height: "4px", borderRadius: "9999px", background: "color-mix(in srgb, var(--boot-text, CanvasText) 12%, transparent)", overflow: "hidden" }}>
            <div className="boot-bar-fill" style={{ height: "100%", width: "33%", borderRadius: "9999px", background: "var(--boot-accent, ButtonText)" }} />
          </div>
          <p id="boot-status-text" style={{ marginTop: "16px", fontSize: "13px", fontWeight: "600", color: "var(--boot-muted, GrayText)", letterSpacing: "0.02em" }}>
            Waking up the server…
          </p>
          <script
            dangerouslySetInnerHTML={{
              __html: `
            setTimeout(function() {
              var el = document.getElementById("boot-status-text");
              if (el) el.textContent = "Almost ready…";
            }, 4000);
            setTimeout(function() {
              var el = document.getElementById("boot-status-text");
              if (el) el.textContent = "Waking up server from cold start…";
            }, 8000);
            setTimeout(function() {
              var el = document.getElementById("boot-status-text");
              if (el) {
                el.innerHTML = 'Still connecting… <a href="javascript:location.reload()" style="color:var(--boot-accent,ButtonText);text-decoration:underline;margin-left:6px;">Tap to retry</a>';
              }
            }, 12000);
          `,
            }}
          />
        </div>
        {children}
        <ScrollRestoration getKey={(location) => location.pathname} />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    markAppActive();
    const splash = document.getElementById("boot-splash");
    if (!splash) return;
    // Quick return: the pre-React script already hid it; just drop the node.
    if (isQuickReturn()) {
      splash.remove();
      return;
    }
    splash.style.opacity = "0";
    const timer = window.setTimeout(() => splash.remove(), 260);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
      console.warn("RIZZ service worker registration failed", error);
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <MotionConfig reducedMotion="user">
          {/* Owns the live voice call so it survives navigation between pages. */}
          <VoiceCallProvider>
            {/* One shared reactor peek for every reaction chip in the app. */}
            <ReactorPeekProvider>
              <Outlet />
            </ReactorPeekProvider>
            {/* GAME BOT overlay: games play over the app while you're in a call */}
            <GameOverlayHost />
            {/* Full-screen luxury gift flex player: subscribes to the gift-drop
                bridge and renders takeovers when a gift lands. Mounted once here
                so it lives across navigation and portals to document.body. */}
            <GiftOverlayPlayer />
          </VoiceCallProvider>
          <Toaster />
          </MotionConfig>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
