import { createFileRoute } from "@tanstack/react-router";

const GROQ_API_URL = "https://api.groq.com/openai/v1";
const DEFAULT_TEXT_MODEL = "openai/gpt-oss-20b";
const INTENTS = ["serious", "casual", "friends", "practice"] as const;
type Intent = (typeof INTENTS)[number];
type DateMode = "video" | "text";
type ChatTurn = { from: "me" | "them"; body: string };

const MAX_TRANSCRIPT_CHARS = 6000;
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60 * 60 * 1000;

const INTENT_LABELS: Record<Intent, string> = {
  serious: "something real",
  casual: "casual, low pressure",
  friends: "new friends first",
  practice: "practice chatting",
};

const REPORT_SYSTEM_PROMPT = `You are Lil Rizz, the warm, sharp, funny dating coach inside RIZZ Date. You read one short random date and give the user one private report.
Rules:
- Be honest, kind and specific. Never invent quotes or facts. Only use what is in the date details and transcript.
- Never rate a person's worth or appearance and never guess protected traits. The score measures conversation chemistry from this one date only.
- Keep advice consent-aware, respectful and fun. Never teach manipulation, games or pressure.
- No emojis. No markdown. Plain conversational English, short sentences.
- highlights: up to 3 short exact quotes from the transcript that show a real moment. Empty array if none. Do not add speaker labels.
- whatWorked: 2 to 3 specific things the user did well.
- doBetter: 2 to 3 gentle, practical changes for next time.
- nextMove: if matched, one ready-to-send message to continue the chat (no surrounding quotes). If not matched, one concrete tip for their next date.
- openers: 3 ready-to-send messages, each one short question or line, tailored to the partner and chat when possible.
- If the date was very short or empty, say so plainly and keep the advice useful.
Return JSON only in the exact schema.`;

const LINES_SYSTEM_PROMPT = `You are Lil Rizz, the warm, sharp, funny dating coach inside RIZZ Date. Write 3 short chat lines the user can send next in a live random date.
Rules:
- React to the recent messages when useful. Keep every line playful, warm and respectful.
- No pressure, no manipulation, no sexual content, no emojis, no markdown, no surrounding quotes.
- Each line is at most 18 words and sounds like a real person typing.
- Also give one tiny tip, at most 14 words.
Return JSON only in the exact schema.`;

type ReportInput = {
  dateMode: DateMode;
  intent: Intent;
  durationSec: number;
  matched: boolean;
  callConnected: boolean;
  rizzLinesUsed: number;
  sharedInterests: string[];
  partnerInterests: string[];
  messages: ChatTurn[];
  voiceNotes: string[];
};

type LinesInput = {
  dateMode: DateMode;
  intent: Intent;
  partnerName: string;
  partnerInterests: string[];
  sharedInterests: string[];
  recentMessages: ChatTurn[];
};

const requestCounts = new Map<string, { count: number; resetsAt: number }>();

function clientKey(request: Request, mode: string): string {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = request.headers.get("cf-connecting-ip") ?? forwardedFor ?? "unknown";
  return `${address}:date-rizz:${mode}`;
}

function isRateLimited(request: Request, mode: string): boolean {
  const now = Date.now();
  if (requestCounts.size > 2_000) {
    for (const [key, value] of requestCounts) {
      if (value.resetsAt <= now) requestCounts.delete(key);
    }
  }
  const key = clientKey(request, mode);
  const current = requestCounts.get(key);
  if (!current || current.resetsAt <= now) {
    requestCounts.set(key, { count: 1, resetsAt: now + RATE_WINDOW_MS });
    return false;
  }
  if (current.count >= RATE_LIMIT) return true;
  current.count += 1;
  return false;
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function cleanModelText(value: unknown, maxLength: number): string {
  const text = cleanText(value, maxLength + 8);
  return text.replace(/^["“]+|["”]+$/g, "").trim().slice(0, maxLength);
}

function cleanStringList(value: unknown, maxItems: number, maxLength: number): string[] {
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

function asIntent(value: unknown): Intent {
  return typeof value === "string" && INTENTS.includes(value as Intent)
    ? (value as Intent)
    : "casual";
}

function asDateMode(value: unknown): DateMode {
  return value === "text" ? "text" : "video";
}

function clampNumber(value: unknown, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function parseChatTurns(value: unknown, maxTurns: number, maxChars: number): ChatTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: ChatTurn[] = [];
  let chars = 0;
  for (let index = value.length - 1; index >= 0; index -= 1) {
    const row = value[index];
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const item = row as Record<string, unknown>;
    const from = item.from === "me" ? "me" : item.from === "them" ? "them" : null;
    const body = cleanText(item.body, 500);
    if (!from || !body || turns.length >= maxTurns) continue;
    if (turns.length > 0 && chars + body.length > maxChars) break;
    turns.unshift({ from, body });
    chars += body.length;
  }
  return turns;
}

function parseReportInput(raw: unknown): ReportInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const messages = parseChatTurns(row.messages, 40, MAX_TRANSCRIPT_CHARS);
  const voiceNotes = cleanStringList(row.voiceNotes, 20, 300);
  if (!messages.length && !voiceNotes.length) return null;
  return {
    dateMode: asDateMode(row.dateMode),
    intent: asIntent(row.intent),
    durationSec: clampNumber(row.durationSec, 0, 7200),
    matched: Boolean(row.matched),
    callConnected: Boolean(row.callConnected),
    rizzLinesUsed: clampNumber(row.rizzLinesUsed, 0, 200),
    sharedInterests: cleanStringList(row.sharedInterests, 8, 32),
    partnerInterests: cleanStringList(row.partnerInterests, 8, 32),
    messages,
    voiceNotes,
  };
}

function parseLinesInput(raw: unknown): LinesInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  return {
    dateMode: asDateMode(row.dateMode),
    intent: asIntent(row.intent),
    partnerName: cleanText(row.partnerName, 40) || "them",
    partnerInterests: cleanStringList(row.partnerInterests, 8, 32),
    sharedInterests: cleanStringList(row.sharedInterests, 8, 32),
    recentMessages: parseChatTurns(row.recentMessages, 8, 2400),
  };
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} min ${rest} sec` : `${minutes} min`;
}

function buildReportUserPrompt(input: ReportInput): string {
  const lines = [
    `Date format: ${input.dateMode} date`,
    `What the user is looking for: ${INTENT_LABELS[input.intent]}`,
    `Length: ${formatDuration(input.durationSec)}`,
    `Video call connected: ${
      input.dateMode === "video" ? (input.callConnected ? "yes" : "no") : "not a video date"
    }`,
    `Spark result: ${input.matched ? "mutual match" : "no mutual match"}`,
  ];
  if (input.sharedInterests.length) {
    lines.push(`Shared interests: ${input.sharedInterests.join(", ")}`);
  }
  if (input.partnerInterests.length) {
    lines.push(`Partner interests: ${input.partnerInterests.join(", ")}`);
  }
  if (input.rizzLinesUsed > 0) {
    lines.push(`Prompt lines the user pulled up: ${input.rizzLinesUsed}`);
  }
  lines.push("", "Chat transcript (You = the user, Them = the date):");
  if (input.messages.length) {
    for (const message of input.messages) {
      lines.push(`${message.from === "me" ? "You" : "Them"}: ${message.body}`);
    }
  } else {
    lines.push("(no chat messages)");
  }
  if (input.voiceNotes.length) {
    lines.push("", "Spoken notes from the user, captured on their own device:");
    for (const note of input.voiceNotes) lines.push(`You (spoken): ${note}`);
  }
  return lines.join("\n");
}

function buildLinesUserPrompt(input: LinesInput): string {
  const lines = [
    `Date format: ${input.dateMode} date`,
    `What the user is looking for: ${INTENT_LABELS[input.intent]}`,
    `Partner's first name: ${input.partnerName}`,
  ];
  if (input.sharedInterests.length) {
    lines.push(`Shared interests: ${input.sharedInterests.join(", ")}`);
  }
  if (input.partnerInterests.length) {
    lines.push(`Partner interests: ${input.partnerInterests.join(", ")}`);
  }
  if (input.recentMessages.length) {
    lines.push("", "Recent chat (You = the user, Them = the date):");
    for (const message of input.recentMessages) {
      lines.push(`${message.from === "me" ? "You" : "Them"}: ${message.body}`);
    }
  } else {
    lines.push("", "No messages yet. Write easy opening lines.");
  }
  return lines.join("\n");
}

function modelName(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_TEXT_MODEL;
}

function aiError(status: number): Response {
  if (status === 429) {
    return Response.json(
      { error: "Rizz AI is cooling down for now. Try again in a little while." },
      { status: 429 },
    );
  }
  if (status === 401 || status === 403) {
    return Response.json({ error: "Rizz AI's key needs attention." }, { status: 502 });
  }
  return Response.json({ error: "Rizz AI couldn't connect right now." }, { status: 502 });
}

async function askGroq(
  apiKey: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const model = modelName();
  const body: Record<string, unknown> = {
    model,
    temperature: 0.65,
    max_completion_tokens: 1100,
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "date_rizz_report",
        strict: true,
        schema: {
          type: "object",
          properties: {
            score: { type: "integer" },
            title: { type: "string" },
            vibe: { type: "string" },
            summary: { type: "string" },
            highlights: { type: "array", items: { type: "string" } },
            whatWorked: { type: "array", items: { type: "string" } },
            doBetter: { type: "array", items: { type: "string" } },
            nextMove: { type: "string" },
            openers: { type: "array", items: { type: "string" } },
          },
          required: [
            "score",
            "title",
            "vibe",
            "summary",
            "highlights",
            "whatWorked",
            "doBetter",
            "nextMove",
            "openers",
          ],
          additionalProperties: false,
        },
      },
    },
    ...payload,
  };
  if (model.includes("gpt-oss")) body.reasoning_effort = "low";

  let response: Response;
  try {
    response = await fetch(`${GROQ_API_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(24_000),
    });
  } catch (error) {
    console.error("Date Rizz AI request failed", error);
    throw new Error("request_failed");
  }
  if (!response.ok) {
    console.error("Date Rizz AI returned status", response.status);
    throw new Error(`status_${response.status}`);
  }
  const result: unknown = await response.json().catch(() => null);
  const choice = (
    result as {
      choices?: Array<{ message?: { content?: string; reasoning?: string }; finish_reason?: string }>;
    } | null
  )?.choices?.[0];
  const candidate = choice?.message?.content;
  if (!candidate) {
    console.error(
      "Date Rizz AI returned an empty reply. finish_reason:",
      choice?.finish_reason,
      "reasoning chars:",
      choice?.message?.reasoning?.length ?? 0,
    );
    return null;
  }
  try {
    const cleaned = candidate
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const parsed: unknown = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    console.error("Date Rizz AI returned invalid JSON");
    return null;
  }
}

async function handleReport(request: Request, apiKey: string, raw: unknown): Promise<Response> {
  const input = parseReportInput(raw);
  if (!input) {
    return Response.json({ error: "This date is too short to read." }, { status: 400 });
  }
  let parsed: Record<string, unknown> | null;
  try {
    parsed = await askGroq(apiKey, {
      messages: [
        { role: "system", content: REPORT_SYSTEM_PROMPT },
        { role: "user", content: buildReportUserPrompt(input) },
      ],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("status_")) {
      return aiError(Number.parseInt(message.slice("status_".length), 10));
    }
    return Response.json({ error: "Rizz AI couldn't connect right now." }, { status: 502 });
  }
  if (!parsed) {
    return Response.json(
      { error: "Rizz AI couldn't find the words just now." },
      { status: 502 },
    );
  }

  const score =
    typeof parsed.score === "number"
      ? parsed.score
      : Number.parseInt(String(parsed.score ?? ""), 10);
  const title = cleanModelText(parsed.title, 80);
  const vibe = cleanModelText(parsed.vibe, 40);
  const summary = cleanModelText(parsed.summary, 520);
  const nextMove = cleanModelText(parsed.nextMove, 280);
  if (!Number.isFinite(score) || !title || !summary || !nextMove) {
    return Response.json(
      { error: "Rizz AI couldn't find the words just now." },
      { status: 502 },
    );
  }
  const report = {
    score: Math.max(0, Math.min(100, Math.round(score))),
    title,
    vibe: vibe || "Date read",
    summary,
    highlights: cleanStringList(parsed.highlights, 3, 140).map((item) =>
      cleanModelText(item, 140),
    ),
    whatWorked: cleanStringList(parsed.whatWorked, 4, 180),
    doBetter: cleanStringList(parsed.doBetter, 4, 180),
    nextMove,
    openers: cleanStringList(parsed.openers, 3, 180).map((item) => cleanModelText(item, 180)),
  };
  return Response.json({ report }, { headers: { "Cache-Control": "no-store" } });
}

async function handleLines(request: Request, apiKey: string, raw: unknown): Promise<Response> {
  const input = parseLinesInput(raw);
  if (!input) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  let parsed: Record<string, unknown> | null = null;
  try {
    const model = modelName();
    const payload: Record<string, unknown> = {
      model,
      temperature: 0.95,
      max_completion_tokens: 500,
      messages: [
        { role: "system", content: LINES_SYSTEM_PROMPT },
        { role: "user", content: buildLinesUserPrompt(input) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "date_rizz_lines",
          strict: true,
          schema: {
            type: "object",
            properties: {
              lines: { type: "array", items: { type: "string" } },
              tip: { type: "string" },
            },
            required: ["lines", "tip"],
            additionalProperties: false,
          },
        },
      },
    };
    if (model.includes("gpt-oss")) payload.reasoning_effort = "low";
    const response = await fetch(`${GROQ_API_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      console.error("Date Rizz lines returned status", response.status);
      return aiError(response.status);
    }
    const result: unknown = await response.json().catch(() => null);
    const candidate = (
      result as { choices?: Array<{ message?: { content?: string } }> } | null
    )?.choices?.[0]?.message?.content;
    if (candidate) {
      const cleaned = candidate
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      try {
        const value: unknown = JSON.parse(
          start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned,
        );
        if (value && typeof value === "object" && !Array.isArray(value)) {
          parsed = value as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }
    }
  } catch (error) {
    console.error("Date Rizz lines request failed", error);
    return Response.json({ error: "Rizz AI couldn't connect right now." }, { status: 502 });
  }
  const lines = cleanStringList(parsed?.lines, 4, 180).map((line) => cleanModelText(line, 180));
  if (!lines.length) {
    return Response.json(
      { error: "Rizz AI couldn't find the words just now." },
      { status: 502 },
    );
  }
  return Response.json(
    {
      lines,
      tip: cleanModelText(parsed?.tip, 90) || "Pick the one that sounds most like you.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

async function handleDateRizzRequest(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "Invalid request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const mode = body.mode;
  if (mode !== "report" && mode !== "lines") {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (isRateLimited(request, mode)) {
    return Response.json(
      { error: "Rizz AI is cooling down for now. Try again in a little while." },
      { status: 429 },
    );
  }
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Rizz AI is not set up yet." }, { status: 503 });
  }
  if (mode === "report") return handleReport(request, apiKey, body.date);
  return handleLines(request, apiKey, body.lines);
}

export const Route = createFileRoute("/api/date-rizz")({
  server: {
    handlers: {
      POST: async ({ request }) => handleDateRizzRequest(request),
    },
  },
});
