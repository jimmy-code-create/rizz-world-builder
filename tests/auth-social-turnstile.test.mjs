/**
 * Sign-in guards: Google through Supabase OAuth, and an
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
const fields = read("lib/auth-fields.ts");
const passwordField = read("components/auth/PasswordField.tsx");
const secured = read("components/auth/SecuredByCloudflare.tsx");
const login = read("routes/login.tsx");
const signup = read("routes/signup.tsx");
const signupData = signup;
const envExample = readRoot(".env.example");

await check("Google sign in through Supabase OAuth, no Discord button", () => {
  assert.match(social, /signInWithOAuth/);
  assert.match(social, /provider/);
  assert.match(social, /"google"/);
  assert.doesNotMatch(social, /"discord"/);
  assert.match(social, /Continue with Google/);
  assert.doesNotMatch(social, /Continue with Discord/);
  assert.match(social, /redirectTo/);
  assert.match(social, /redirectTo: `\$\{window\.location\.origin\}\/login`/);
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

await check("Secured by Cloudflare note only shows when the bot check is on", () => {
  assert.match(secured, /turnstileEnabled/);
  assert.match(secured, /Secured by/);
  assert.match(secured, /Cloudflare/);
  assert.match(login, /<SecuredByCloudflare/);
  assert.match(signupData, /<SecuredByCloudflare/);
});

await check("password boxes have a show and hide eye button", () => {
  assert.match(passwordField, /EyeOff/);
  assert.match(passwordField, /Hide password/);
  assert.match(passwordField, /Show password/);
  assert.match(passwordField, /h-11 w-11/);
  assert.match(login, /<PasswordField/);
  assert.match(signupData, /<PasswordField/);
});

await check("sign-up checks the username live and never trusts it", () => {
  assert.match(fields, /checkUsernameAvailable/);
  assert.match(fields, /profiles/);
  assert.match(fields, /ilike\("username"/);
  assert.match(signupData, /setTimeout/);
  assert.match(signupData, /400/);
  assert.match(signupData, /is available/);
  assert.match(signupData, /is taken/);
  // The database unique rule is the real safety net; the check is advice.
  assert.match(fields, /unique/);
});

await check("password strength is shown and long enough is required", () => {
  assert.match(fields, /passwordStrength/);
  assert.match(fields, /Strong/);
  assert.match(signupData, /strength/);
  assert.match(signupData, /minLength=\{8\}/);
});

await check("Google logo is present and no Discord logo remains", () => {
  assert.match(social, /#4285F4/);
  assert.doesNotMatch(social, /127\.14 96\.36/);
});
