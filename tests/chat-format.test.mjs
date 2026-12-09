/**
 * The shared chat format: slash styles at the start of a draft become stored
 * Markdown, and everything else stays exactly as typed.
 *
 * Run: node --experimental-strip-types tests/chat-format.test.mjs
 */
import assert from "node:assert/strict";
import {
  parseChat,
  chatToMarkdown,
  addChatStyle,
  removeChatStyle,
  stripChatFormat,
} from "../src/lib/chat-format.ts";

let passed = 0;
const check = (name, fn) => {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`FAIL - ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
};

check("hello is a normal message", () => {
  const p = parseChat("hello");
  assert.deepEqual(p.commands, []);
  assert.equal(chatToMarkdown(p), "hello");
});

check("/bold hello stores bold hello", () => {
  const p = parseChat("/bold hello");
  assert.deepEqual(p.commands, ["bold"]);
  assert.equal(chatToMarkdown(p), "**hello**");
});

check("/spoiler secret stores a hidden word", () => {
  assert.equal(chatToMarkdown(parseChat("/spoiler secret")), "||secret||");
});

check("/big /spoiler hi combines both", () => {
  assert.equal(chatToMarkdown(parseChat("/big /spoiler hi")), "# ||hi||");
});

check("a command in the middle is normal text", () => {
  const p = parseChat("I like /bold");
  assert.deepEqual(p.commands, []);
  assert.equal(chatToMarkdown(p), "I like /bold");
});

check("a command with no message is not sendable", () => {
  assert.equal(parseChat("/bold").missing, true);
  assert.equal(parseChat("  /bold  ").missing, true);
  assert.equal(parseChat("/bold hi").missing, false);
});

check("//bold hi escapes to plain /bold hi", () => {
  const p = parseChat("//bold hi");
  assert.deepEqual(p.commands, []);
  assert.equal(p.text, "/bold hi");
  assert.equal(chatToMarkdown(p), "/bold hi");
});

check("unknown commands stay as typed", () => {
  for (const draft of ["/hello hi", "/play song", "/bigish hi"]) {
    assert.deepEqual(parseChat(draft).commands, []);
    assert.equal(chatToMarkdown(parseChat(draft)), draft);
  }
});

check("commands are case-insensitive", () => {
  assert.equal(chatToMarkdown(parseChat("/Bold hello")), "**hello**");
  assert.equal(chatToMarkdown(parseChat("/SPOILER x")), "||x||");
});

check("chips add and remove without losing the message", () => {
  const withBold = addChatStyle("hello", "bold");
  assert.equal(withBold, "/bold hello");
  assert.equal(addChatStyle(withBold, "spoiler"), "/bold /spoiler hello");
  assert.equal(removeChatStyle(withBold, "bold"), "hello");
});

check("quote and code become stored Markdown", () => {
  assert.equal(chatToMarkdown(parseChat("/quote hi")), "> hi");
  assert.equal(chatToMarkdown(parseChat("/code x = 1")), "`x = 1`");
});

check("previews hide spoilers", () => {
  assert.equal(stripChatFormat("a ||secret|| b"), "a Spoiler b");
  assert.equal(stripChatFormat("# **big** news"), "big news");
});

console.log(`\n${passed} checks passed.`);
