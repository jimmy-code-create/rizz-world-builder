/**
 * Sign-in guards: Google and Discord through Supabase OAuth, and an
 * optional Cloudflare Turnstile bot check that can never lock people out
 * when it has no key.
 *
 * Run: node tests/auth-social-turnstile.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`FAIL - ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const readRoot = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const social = read("components/SocialAuthButtons.tsx");
const widget = read("components/TurnstileWidget.tsx");
const config = read("lib/turnstile.ts");
const login = read("routes/login.tsx");
const signup = read("routes/signup.tsx");
const envExample = readRoot(".env.example");

await check("Google and Discord sign in through Supabase OAuth", () => {
  assert.match(social, /signInWithOAuth/);
  assert.match(social, /provider/);
  assert.match(social, /"google"/);
  assert.match(social, /"discord"/);
  assert.match(social, /Continue with Google/);
  assert.match(social, /Continue with Discord/);
  assert.match(social, /redirectTo/);
});

await check("both auth screens show the social buttons", () => {
  assert.match(login, /<SocialAuthButtons/);
  assert.match(signup, /<SocialAuthButtons/);
  assert.match(login, /from "@\/components\/SocialAuthButtons"/);
  assert.match(signup, /from "@\/components\/SocialAuthButtons"/);
});

await check("the bot check is optional and safe when no key is set", () => {
  assert.match(config, /VITE_TURNSTILE_SITE_KEY/);
  assert.match(config, /turnstileEnabled/);
  assert.match(widget, /challenges\.cloudflare\.com\/turnstile/);
  assert.match(widget, /if \(!turnstileEnabled\) return null/);
  assert.doesNotMatch(widget, /TURNSTILE_SECRET/);
});

await check("email forms send the bot-check token only when it is on", () => {
  assert.match(login, /captchaToken/);
  assert.match(login, /turnstileEnabled \? \{ captchaToken \} : undefined/);
  assert.match(signup, /captchaToken: captchaOptions\?\.captchaToken/);
  assert.match(login, /<TurnstileWidget/);
  assert.match(signup, /<TurnstileWidget/);
});

await check("setup notes tell the owner exactly where keys go", () => {
  assert.match(config, /Supabase dashboard/);
  assert.match(envExample, /VITE_TURNSTILE_SITE_KEY/);
  assert.match(envExample, /Authentication → Providers/);
});

console.log(`\n${passed} checks passed${process.exitCode ? " (with failures)" : ""}.`);
