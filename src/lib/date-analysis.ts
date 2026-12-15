import type { DateIntent, DateMode } from "@/lib/date-roulette";

/**
 * Rizz AI date analysis.
 *
 * A report is built from three things only: the text chat, call signals (video
 * connected, length, mode) and optional voice notes captured on the user's own
 * device. The transcript is sent once to `/api/date-rizz` and never stored.
 * When the AI endpoint is missing or fails, the local builder still produces a
 * useful report with no network call.
 */

export const DATE_AI_ENDPOINT = "/api/date-rizz";
const MAX_TRANSCRIPT_CHARS = 6000;

export type DateAnalysisMessage = {
  from: "me" | "them";
  body: string;
  at: number;
};

export type DateAnalysisInput = {
  mode: DateMode;
  intent: DateIntent;
  partnerName: string;
  partnerInterests: string[];
  sharedInterests: string[];
  durationSec: number;
  matched: boolean;
  callConnected: boolean;
  rizzLinesUsed: number;
  messages: DateAnalysisMessage[];
  voiceNotes: string[];
};

export type DateReportStats = {
  yourMessages: number;
  theirMessages: number;
  durationSec: number;
  voiceNotes: number;
  callConnected: boolean;
};

export type DateReport = {
  source: "ai" | "local";
  score: number;
  title: string;
  vibe: string;
  summary: string;
  highlights: string[];
  whatWorked: string[];
  doBetter: string[];
  nextMove: string;
  openers: string[];
  stats: DateReportStats;
};

export type SmartLinesInput = {
  mode: DateMode;
  intent: DateIntent;
  partnerName: string;
  partnerInterests: string[];
  sharedInterests: string[];
  recentMessages: Array<{ from: "me" | "them"; body: string }>;
};

export type SmartLinesResult = {
  source: "ai" | "local";
  lines: string[];
  tip: string;
};

export type DateReportPayload = {
  dateMode: DateMode;
  intent: DateIntent;
  durationSec: number;
  matched: boolean;
  callConnected: boolean;
  rizzLinesUsed: number;
  sharedInterests: string[];
  partnerInterests: string[];
  messages: Array<{ from: "me" | "them"; body: string }>;
  voiceNotes: string[];
};

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function cleanList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const text = cleanText(item, maxLength);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    result.push(text);
    if (result.length >= maxItems) break;
  }
  return result;
}

function cleanInterests(value: unknown, maxItems = 8): string[] {
  return cleanList(value, maxItems, 32);
}

export function firstNameOf(name: string): string {
  return cleanText(name, 60).split(/\s+/)[0] || "them";
}

function snippet(text: string, maxLength = 60): string {
  const clean = cleanText(text, 400);
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

function cleanMessages(messages: DateAnalysisMessage[]): DateAnalysisMessage[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(
      (message): message is DateAnalysisMessage =>
        Boolean(message) &&
        (message.from === "me" || message.from === "them") &&
        typeof message.body === "string" &&
        Boolean(message.body.trim()),
    )
    .map((message, index) => ({
      from: message.from,
      body: cleanText(message.body, 500),
      at: typeof message.at === "number" && Number.isFinite(message.at) ? message.at : index,
    }))
    .filter((message) => Boolean(message.body))
    .slice(-60);
}

/** The exact payload sent to the server: capped from the newest message back. */
export function buildDateReportPayload(input: DateAnalysisInput): DateReportPayload {
  const messages = cleanMessages(input.messages);
  const limited: Array<{ from: "me" | "them"; body: string }> = [];
  let chars = 0;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    const body = message.body.slice(0, 500);
    if (limited.length >= 40) break;
    if (limited.length > 0 && chars + body.length > MAX_TRANSCRIPT_CHARS) break;
    limited.unshift({ from: message.from, body });
    chars += body.length;
  }
  return {
    dateMode: input.mode,
    intent: input.intent,
    durationSec: Math.min(7200, Math.max(0, Math.round(input.durationSec || 0))),
    matched: Boolean(input.matched),
    callConnected: Boolean(input.callConnected),
    rizzLinesUsed: Math.min(200, Math.max(0, Math.round(input.rizzLinesUsed || 0))),
    sharedInterests: cleanInterests(input.sharedInterests),
    partnerInterests: cleanInterests(input.partnerInterests),
    messages: limited,
    voiceNotes: cleanList(input.voiceNotes, 20, 300),
  };
}

export function dateReportStats(input: DateAnalysisInput): DateReportStats {
  const chat = cleanMessages(input.messages);
  return {
    yourMessages: chat.filter((message) => message.from === "me").length,
    theirMessages: chat.filter((message) => message.from === "them").length,
    durationSec: Math.max(0, Math.round(input.durationSec || 0)),
    voiceNotes: cleanList(input.voiceNotes, 20, 300).length,
    callConnected: Boolean(input.callConnected),
  };
}

/**
 * A deterministic, useful report built from the date's own signals.
 * It runs instantly and is also the fallback when Rizz AI is unavailable.
 */
export function buildLocalDateReport(input: DateAnalysisInput): DateReport {
  const chat = cleanMessages(input.messages);
  const mine = chat.filter((message) => message.from === "me");
  const theirs = chat.filter((message) => message.from === "them");
  const partner = firstNameOf(input.partnerName);
  const partnerInterests = cleanInterests(input.partnerInterests);
  const shared = cleanInterests(input.sharedInterests);
  const voiceNotes = cleanList(input.voiceNotes, 20, 300);
  const partnerInterestList = cleanInterests(input.partnerInterests);
  const total = chat.length;
  const myQuestions = mine.filter((message) => message.body.includes("?")).length;
  const theirQuestions = theirs.filter((message) => message.body.includes("?")).length;
  const callOn = input.mode === "video" && Boolean(input.callConnected);
  const durationSec = Math.max(0, Math.round(input.durationSec || 0));
  const lastTheirs = [...theirs].reverse()[0];
  const topic = shared[0] ?? partnerInterests[0] ?? "";

  let score = 34;
  if (total > 0) {
    score += Math.min(14, total * 2);
    if (mine.length > 0 && theirs.length > 0) score += 10;
    if (mine.length >= 2 && theirs.length >= 2) score += 6;
    score += Math.min(12, myQuestions * 4 + theirQuestions * 3);
    const balance =
      Math.min(mine.length, theirs.length) /
      Math.max(1, Math.max(mine.length, theirs.length));
    score += Math.round(balance * 8);
    if (shared.length) score += Math.min(9, shared.length * 5);
    if (durationSec >= 60) score += 4;
    if (durationSec >= 180) score += 5;
    if (callOn) score += 4;
    if (voiceNotes.length) score += 2;
  } else if (callOn && durationSec >= 30) {
    score += 8 + Math.min(10, Math.floor(durationSec / 60) * 2);
  }
  score = Math.max(20, Math.min(96, Math.round(score)));

  let title: string;
  let vibe: string;
  if (total === 0 && voiceNotes.length === 0) {
    title = callOn && durationSec >= 30 ? "Quiet call, short read" : "Too short to read";
    vibe = "Quick date";
  } else if (score >= 82) {
    title = "Easy chemistry";
    vibe = myQuestions + theirQuestions >= 3 ? "Playful banter" : "Warm flow";
  } else if (score >= 68) {
    title = "Warm connection";
    vibe = "Sweet and steady";
  } else if (score >= 52) {
    title = "Slow burn";
    vibe = "Gentle start";
  } else {
    title = total <= 2 ? "Just getting started" : "Mixed signals";
    vibe = total <= 2 ? "Small spark" : "Quiet stretch";
  }

  const timeShort =
    durationSec >= 60 ? `${Math.round(durationSec / 60)} min` : `${durationSec} sec`;
  let summary: string;
  if (total === 0 && voiceNotes.length === 0) {
    summary =
      callOn && durationSec >= 30
        ? `You stayed on video for ${timeShort} but no chat messages landed. Rizz AI can only read the call signals here, so this is a short read.`
        : "This date ended before the chat got going. That happens — the next one is a fresh start.";
  } else {
    const questionLine =
      myQuestions > 0
        ? myQuestions === 1
          ? "You asked a question and kept the door open."
          : `You asked ${myQuestions} questions and kept the conversation moving.`
        : "You kept the chat going, mostly with statements.";
    const sharedLine = shared.length
      ? ` Shared ground: ${shared.slice(0, 2).join(" and ")}.`
      : "";
    summary = `You sent ${mine.length} message${mine.length === 1 ? "" : "s"} and ${partner} sent ${theirs.length}. ${questionLine}${sharedLine}`;
  }

  const highlightSource = [
    ...[...theirs].reverse().filter((message) => message.body.length >= 8),
    ...[...mine].reverse().filter((message) => message.body.length >= 12),
  ];
  const highlights: string[] = [];
  for (const message of highlightSource) {
    if (highlights.length >= 3) break;
    const label = message.from === "them" ? partner : "You";
    const line = `${label}: “${snippet(message.body, 90)}”`;
    if (!highlights.some((item) => item === line)) highlights.push(line);
  }
  if (!highlights.length && voiceNotes.length) {
    highlights.push(`You (spoken): “${snippet(voiceNotes[0], 90)}”`);
  }

  const worked: string[] = [];
  if (theirs.length >= 2) {
    worked.push(`Kept the reply loop going — ${partner} answered ${theirs.length} times.`);
  }
  if (myQuestions > 0) {
    worked.push(
      myQuestions === 1
        ? "You asked a question instead of letting the chat stall."
        : `You asked ${myQuestions} questions and gave ${partner} easy ways in.`,
    );
  }
  if (shared.length) worked.push(`You found shared ground: ${shared.slice(0, 2).join(" and ")}.`);
  if (callOn && durationSec >= 45) worked.push("You stayed on video long enough to give it a real chance.");
  if (voiceNotes.length) worked.push("You spoke up — voice notes gave Rizz AI more to work with.");
  if (input.rizzLinesUsed > 0 && total > 0) worked.push("You used a prompt when the words did not come.");
  if (!worked.length) {
    worked.push("You showed up and gave a random date a real chance.");
    worked.push("You ended it cleanly instead of dragging it out.");
  }

  const better: string[] = [];
  if (total === 0) {
    better.push("Send one easy question early so there is something to react to.");
    better.push(
      input.mode === "video"
        ? "If video feels quiet, say a quick “hey, can you hear me?” to break the ice."
        : "If the text chat stalls, try a video date next time.",
    );
  } else {
    if (myQuestions === 0) {
      better.push("Ask one open question next time — “what's been the best part of your week?” beats a statement.");
    }
    if (theirQuestions === 0 && theirs.length > 0) {
      better.push(`Give ${partner} room to ask too: share a quick opinion, then pause.`);
    }
    if (mine.length > Math.max(theirs.length * 2, theirs.length + 2)) {
      better.push("Match their pace. If they send short replies, try shorter messages.");
    }
    if (total <= 2) {
      better.push("You moved on before the chat warmed up. Give the next one two or three extra minutes.");
    }
    if (input.mode === "video" && !callOn) {
      better.push("Video never connected. Check camera and mic before you tap Ready next time.");
    }
    if (input.mode === "video" && callOn && myQuestions + theirQuestions === 0) {
      better.push("Say what you are thinking out loud on video; silence reads as disinterest.");
    }
    if (!better.length) {
      better.push("Try one playful question when the chat dips — it changes the energy.");
    }
    if (better.length < 2) {
      better.push("End with one clear, specific callback to something they said.");
    }
  }

  let nextMove: string;
  if (input.matched) {
    if (lastTheirs && lastTheirs.body.length >= 12) {
      nextMove = `Hey ${partner} — still thinking about “${snippet(lastTheirs.body, 48)}”. I need the full story.`;
    } else if (topic) {
      nextMove = shared.length
        ? `Hey ${partner} — okay, we're both into ${topic}. What got you into it?`
        : `Hey ${partner} — I saw ${topic} on your profile. What's the story there?`;
    } else {
      nextMove = `Hey ${partner}, glad we matched. What's something you're looking forward to this week?`;
    }
  } else if (total === 0) {
    nextMove = "On your next date, open with one simple question in the first 20 seconds.";
  } else if (myQuestions === 0) {
    nextMove = "Next date, ask one open question instead of only sharing facts about yourself.";
  } else if (mine.length > Math.max(theirs.length * 2, theirs.length + 2)) {
    nextMove = "Next date, match their pace. Short replies are fine — give them room to ask too.";
  } else {
    nextMove = "Next date, follow up on one detail they mention instead of changing topic.";
  }

  const openers: string[] = [];
  if (topic) {
    openers.push(
      shared.length
        ? `Okay, ${topic} person — what got you into it?`
        : `I saw ${topic} on your profile. What's your best story with it?`,
    );
  }
  if (lastTheirs) {
    openers.push(`You said “${snippet(lastTheirs.body, 46)}” and I want the full story.`);
  }
  openers.push("Random question: what's been the best part of your week?");
  openers.push(
    `Hey ${partner}, your profile made me curious — what do you do when you have a free afternoon?`,
  );
  if (partnerInterestList.length === 0 && shared.length === 0) {
    openers.push("Quick one: what's a tiny thing that instantly makes your day better?");
  }
  const uniqueOpeners = cleanList(openers, 3, 180);
  while (uniqueOpeners.length < 3) {
    uniqueOpeners.push("What's something you're looking forward to this week?");
  }

  return {
    source: "local",
    score,
    title,
    vibe,
    summary,
    highlights,
    whatWorked: worked.slice(0, 3),
    doBetter: better.slice(0, 3),
    nextMove,
    openers: uniqueOpeners,
    stats: dateReportStats(input),
  };
}

/** Validates and trims the model's JSON before it becomes a report. */
export function normalizeDateReport(
  raw: unknown,
  input: DateAnalysisInput,
): DateReport | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const scoreRaw =
    typeof row.score === "number" ? row.score : Number.parseInt(String(row.score ?? ""), 10);
  if (!Number.isFinite(scoreRaw)) return null;
  const title = cleanText(row.title, 80);
  const summary = cleanText(row.summary, 520);
  const nextMove = cleanText(row.nextMove, 280);
  if (!title || !summary || !nextMove) return null;
  const fallback = buildLocalDateReport(input);
  const openers = cleanList(row.openers, 3, 180);
  return {
    source: "ai",
    score: Math.max(0, Math.min(100, Math.round(scoreRaw))),
    title,
    vibe: cleanText(row.vibe, 40) || "Date read",
    summary,
    highlights: cleanList(row.highlights, 3, 140),
    whatWorked: cleanList(row.whatWorked, 4, 180),
    doBetter: cleanList(row.doBetter, 4, 180),
    nextMove,
    openers: openers.length ? openers : fallback.openers,
    stats: dateReportStats(input),
  };
}

export function buildSmartLinesPayload(input: SmartLinesInput): {
  dateMode: DateMode;
  intent: DateIntent;
  partnerName: string;
  partnerInterests: string[];
  sharedInterests: string[];
  recentMessages: Array<{ from: "me" | "them"; body: string }>;
} {
  const recentMessages = (Array.isArray(input.recentMessages) ? input.recentMessages : [])
    .filter(
      (message) =>
        Boolean(message) &&
        (message.from === "me" || message.from === "them") &&
        typeof message.body === "string" &&
        Boolean(message.body.trim()),
    )
    .slice(-8)
    .map((message) => ({
      from: message.from,
      body: cleanText(message.body, 300),
    }));
  return {
    dateMode: input.mode,
    intent: input.intent,
    partnerName: cleanText(input.partnerName, 40) || "them",
    partnerInterests: cleanInterests(input.partnerInterests),
    sharedInterests: cleanInterests(input.sharedInterests),
    recentMessages,
  };
}

async function postDateRizz<T>(payload: unknown, timeoutMs: number): Promise<T | null> {
  if (typeof fetch !== "function") return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(DATE_AI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json().catch(() => null)) as T | null;
  } catch (error) {
    console.debug("Rizz AI request failed", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches the Rizz AI report once. Always resolves with a usable report. */
export async function fetchDateReport(input: DateAnalysisInput): Promise<DateReport> {
  const fallback = buildLocalDateReport(input);
  const payload = buildDateReportPayload(input);
  if (!payload.messages.length && !payload.voiceNotes.length) return fallback;

  const data = await postDateRizz<{ report?: unknown }>({ mode: "report", date: payload }, 22_000);
  const report = normalizeDateReport(data?.report, input);
  return report ?? fallback;
}

/** Fetches three lines for the current chat. Falls back to local lines. */
export async function fetchSmartDateLines(
  input: SmartLinesInput,
  fallbackLines: string[],
): Promise<SmartLinesResult> {
  const fallback: SmartLinesResult = {
    source: "local",
    lines: cleanList(fallbackLines, 4, 180),
    tip: "Pick the one that sounds most like you.",
  };
  const payload = buildSmartLinesPayload(input);
  const data = await postDateRizz<{ lines?: unknown; tip?: unknown }>(
    { mode: "lines", lines: payload },
    16_000,
  );
  const lines = cleanList(data?.lines, 4, 180);
  if (!lines.length) return fallback;
  return {
    source: "ai",
    lines,
    tip: cleanText(data?.tip, 90) || fallback.tip,
  };
}
