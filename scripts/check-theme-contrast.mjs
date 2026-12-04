#!/usr/bin/env node
/**
 * WCAG contrast gate for every theme × mode pair.
 *
 * Parses the semantic token matrix out of src/styles.css and checks the
 * foreground/background pairs the UI actually uses. Fails on any pair below
 * its threshold.
 *
 * Run: node scripts/check-theme-contrast.mjs
 */
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const css = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
  selector: match[1].trim().replace(/\s+/g, " "),
  body: match[2],
}));

function tokens(body) {
  const values = {};
  for (const match of body.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    values[match[1]] = match[2];
  }
  return values;
}

function block(selector) {
  const found = blocks.find((entry) => entry.selector === selector);
  if (!found) throw new Error(`Missing token block: ${selector}`);
  return tokens(found.body);
}

const base = block(":root");
const fallbacks = {
  light: block('[data-mode="light"]'),
  dark: {},
  amoled: block('[data-mode="amoled"]'),
};

const themes = ["nightclub", "clean", "midnight", "sunset", "cyber", "pastel"];
const modes = ["light", "dark", "amoled"];

function channels(hex) {
  const value = hex.replace("#", "");
  const expanded =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value.slice(0, 6);
  return [0, 2, 4].map((offset) => Number.parseInt(expanded.slice(offset, offset + 2), 16) / 255);
}

function luminance(hex) {
  return channels(hex)
    .map((channel) =>
      channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    )
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** [foreground token, background token, minimum ratio, rationale] */
const pairs = [
  ["text", "bg", 4.5, "body text"],
  ["text", "surface", 4.5, "card text"],
  ["text", "surface-2", 4.5, "raised card text"],
  ["text", "surface-3", 4.5, "control text"],
  ["text-muted", "bg", 4.5, "muted body text"],
  ["text-muted", "surface", 4.5, "muted card text"],
  ["text-muted", "surface-2", 4.5, "muted raised text"],
  ["text-muted", "surface-3", 4.5, "muted control text"],
  ["text-faint", "bg", 3, "decorative/large faint text"],
  ["text-faint", "surface", 3, "decorative/large faint card text"],
  ["text-faint", "surface-2", 3, "decorative/large faint raised text"],
  ["primary-contrast", "primary", 4.5, "primary button label"],
  ["accent-contrast", "accent", 4.5, "accent button label"],
  ["danger-contrast", "danger", 4.5, "danger button label"],
  ["success-contrast", "success", 4.5, "success button label"],
  ["warning-contrast", "warning", 4.5, "warning button label"],
  ["border", "bg", 3, "interactive boundary"],
  ["border", "surface", 3, "interactive boundary on card"],
  ["danger", "bg", 4.5, "danger text"],
  ["danger", "surface", 4.5, "danger text on card"],
  ["danger", "surface-2", 4.5, "danger text on raised card"],
  ["success", "bg", 4.5, "success text"],
  ["success", "surface", 4.5, "success text on card"],
  ["success", "surface-2", 4.5, "success text on raised card"],
  ["warning", "bg", 4.5, "warning text"],
  ["warning", "surface", 4.5, "warning text on card"],
  ["warning", "surface-2", 4.5, "warning text on raised card"],
  ["info", "bg", 4.5, "info text"],
  ["info", "surface", 4.5, "info text on card"],
  ["info", "surface-2", 4.5, "info text on raised card"],
  ["media-text", "media-bg", 4.5, "media overlay text"],
  ["media-text", "media-surface", 4.5, "media panel text"],
];

const failures = [];

for (const theme of themes) {
  for (const mode of modes) {
    const overrides =
      theme === "nightclub"
        ? {}
        : block(`[data-theme="${theme}"][data-mode="${mode}"]`);
    const values = { ...base, ...fallbacks[mode], ...overrides };
    const required = ["bg", "surface", "surface-2", "text", "text-muted", "primary"];
    for (const token of required) {
      if (!values[token]) failures.push(`${theme}/${mode}: missing --${token}`);
    }
    for (const [foreground, background, minimum, rationale] of pairs) {
      const ratio = contrast(values[foreground], values[background]);
      if (ratio < minimum) {
        failures.push(
          `${theme}/${mode}: ${foreground} on ${background} = ${ratio.toFixed(2)}:1 ` +
            `(needs ${minimum}:1, ${rationale})`,
        );
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`Theme contrast gate failed (${failures.length}):\n`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

const checks = themes.length * modes.length * pairs.length;
console.log(
  `Theme contrast gate: ${checks} foreground/background pairs across ` +
    `${themes.length} themes × ${modes.length} modes all pass WCAG AA.`,
);
