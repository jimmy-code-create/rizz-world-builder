/**
 * The one chat text format.
 *
 * Composer slash styles and inline Markdown both end up as the same stored
 * text, so every surface (realm chat, DMs, groups, replies, pins, search)
 * reads one format. Commands exist only at the start of a draft: they are
 * turned into Markdown before the row is saved, which is why the command word
 * never appears in the sent message.
 *
 * Nothing here renders HTML. The output is plain text that <MarkdownText />
 * turns into React nodes, and links only survive if they are http(s).
 */

export const STYLE_COMMANDS = [
  { name: "bold", label: "Bold", example: "/bold hello", hint: "Strong text" },
  { name: "big", label: "Big", example: "/big hello", hint: "Larger heading text" },
  { name: "small", label: "Small", example: "/small hello", hint: "Quiet small text" },
  { name: "italic", label: "Italic", example: "/italic hello", hint: "Slanted text" },
  { name: "underline", label: "Underline", example: "/underline hello", hint: "Underlined text" },
  { name: "strike", label: "Strike", example: "/strike hello", hint: "Crossed-out text" },
  { name: "spoiler", label: "Spoiler", example: "/spoiler secret", hint: "Hidden until tapped" },
  { name: "quote", label: "Quote", example: "/quote hello", hint: "Quoted line" },
  { name: "code", label: "Code", example: "/code npm run dev", hint: "Monospace code" },
] as const;

export type ChatStyle = (typeof STYLE_COMMANDS)[number]["name"];

const STYLE_NAMES = new Set<string>(STYLE_COMMANDS.map((command) => command.name));

export type ParsedChat = {
  /** Leading style commands, lowercase and de-duplicated, in typed order. */
  commands: ChatStyle[];
  /** The message with the command words removed. */
  text: string;
  /** The draft began with `//`, so the first slash is literal text. */
  escaped: boolean;
  /** A command was typed but no message follows it. */
  missing: boolean;
};

const LEADING_COMMAND = /^\s*\/([A-Za-z]+)(?:\s+|$)/;

/**
 * Splits a draft into leading style commands and the message.
 *
 * Only the start counts: "I like /bold" is a normal message because the slash
 * is not the first token. An unknown word such as "/hello" is left alone, and
 * "//bold hi" is the escape hatch that shows "/bold hi" as plain text.
 */
export function parseChat(input: string): ParsedChat {
  const raw = input.replace(/\r\n/g, "\n");
  if (raw.startsWith("//")) {
    return { commands: [], text: raw.slice(1), escaped: true, missing: false };
  }

  const commands: ChatStyle[] = [];
  let rest = raw;
  for (;;) {
    const match = LEADING_COMMAND.exec(rest);
    if (!match) break;
    const name = match[1].toLowerCase();
    if (!STYLE_NAMES.has(name)) break;
    const style = name as ChatStyle;
    if (!commands.includes(style)) commands.push(style);
    rest = rest.slice(match[0].length);
  }

  const text = commands.length ? rest.replace(/^\s+/, "") : raw;
  return {
    commands,
    text,
    escaped: false,
    missing: commands.length > 0 && text.trim().length === 0,
  };
}

/** Wraps the message in the inline markers exactly once per style. */
function wrapInline(text: string, commands: ChatStyle[]): string {
  let out = text;
  if (commands.includes("spoiler")) out = `||${out}||`;
  if (commands.includes("strike")) out = `~~${out}~~`;
  if (commands.includes("underline")) out = `__${out}__`;
  if (commands.includes("italic")) out = `_${out}_`;
  if (commands.includes("bold")) out = `**${out}**`;
  return out;
}

/**
 * The exact text saved to the database for a slash-styled draft.
 * A draft without commands is returned untouched, so bot commands such as
 * `/play` still reach the bot.
 */
export function chatToMarkdown(parsed: ParsedChat): string {
  if (!parsed.commands.length) return parsed.text;
  const lines = parsed.text.split("\n");

  let body: string;
  if (parsed.commands.includes("code")) {
    body =
      lines.length > 1
        ? `\`\`\`\n${parsed.text}\n\`\`\``
        : `\`${parsed.text}\``;
  } else {
    body = wrapInline(parsed.text, parsed.commands);
  }

  if (parsed.commands.includes("quote")) {
    body = body
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
  }

  if (parsed.commands.includes("big")) body = `# ${body}`;
  else if (parsed.commands.includes("small")) body = `-# ${body}`;

  return body;
}

/** Adds one command to a draft, keeping the message and existing order. */
export function addChatStyle(input: string, style: ChatStyle): string {
  const parsed = parseChat(input);
  if (parsed.commands.includes(style)) return input;
  if (parsed.escaped) return `/${style} ${input.slice(1)}`;
  const commands = [...parsed.commands, style].map((name) => `/${name}`).join(" ");
  return parsed.text ? `${commands} ${parsed.text}` : `${commands} `;
}

/** Removes one command; the message stays and becomes normal when none remain. */
export function removeChatStyle(input: string, style: ChatStyle): string {
  const parsed = parseChat(input);
  if (!parsed.commands.includes(style)) return input;
  if (parsed.escaped) return input;
  const commands = parsed.commands.filter((name) => name !== style);
  if (!commands.length) return parsed.text;
  return `${commands.map((name) => `/${name}`).join(" ")} ${parsed.text}`.trimEnd();
}

/** True when a typed prefix names a style command (menu filtering). */
export function filterStyleCommands(query: string) {
  const needle = query.replace(/^\//, "").toLowerCase();
  if (!needle) return [...STYLE_COMMANDS];
  return STYLE_COMMANDS.filter((command) => command.name.startsWith(needle));
}

/**
 * Spoiler-safe plain text for reply quotes, notifications, search hits and
 * pins: markers are removed, and a spoiler keeps its width but not its words.
 */
export function stripChatFormat(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\|\|([\s\S]*?)\|\|/g, "Spoiler")
    .replace(/```[A-Za-z0-9+#._-]*\n?([\s\S]*?)```/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi, "$1")
    .replace(/(\*\*|__|~~)(.*?)\1/g, "$2")
    .replace(/(^|[\s(])_([^_\n]+)_/g, "$1$2")
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1$2")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*#\s+/gm, "")
    .replace(/^\s*-#\s+/gm, "")
    .trim();
}
