import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  MessageCircle,
  Mic,
  Phone,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import type { DateReport } from "@/lib/date-analysis";
import { formatDateElapsed, type DateMode } from "@/lib/date-roulette";
import { toast } from "@/lib/toast";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the older copy path.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * The private Rizz AI read of one date.
 *
 * Text chat, call signals and optional voice notes become one honest report:
 * a conversation score, what worked, what to try next, and ready-to-send
 * lines. It never claims to know more than the date gave it.
 */
export function DateReportCard({
  report,
  loading,
  mode,
  matched,
}: {
  report: DateReport | null;
  loading: boolean;
  mode: DateMode;
  matched: boolean;
}) {
  const [copied, setCopied] = useState<string | null>(null);

  const copyValue = async (key: string, text: string) => {
    const ok = await copyText(text);
    if (!ok) {
      toast.error("Couldn't copy. Select the text instead.");
      return;
    }
    setCopied(key);
    toast.success("Copied");
    window.setTimeout(() => {
      setCopied((current) => (current === key ? null : current));
    }, 1600);
  };

  if (loading || !report) {
    return (
      <section className="date-report date-report--loading" role="status" aria-live="polite">
        <div className="date-report__loading-head">
          <span className="date-report__ai-icon" aria-hidden="true">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="date-kicker">Rizz AI · Date report</p>
            <h2>Reading the date…</h2>
          </div>
        </div>
        <p className="date-report__loading-copy">
          Checking the chat, the pacing and the call signals.
        </p>
        <div className="date-report__loading-bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </section>
    );
  }

  const { stats } = report;
  const totalMessages = stats.yourMessages + stats.theirMessages;
  const ringRadius = 20;
  const ringLength = 2 * Math.PI * ringRadius;
  const ringDash = (Math.max(0, Math.min(100, report.score)) / 100) * ringLength;

  return (
    <section className="date-report" aria-label="Rizz AI date report">
      <header className="date-report__head">
        <div
          className="date-report__score"
          role="img"
          aria-label={`Conversation score ${report.score} out of 100`}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r={ringRadius} className="date-report__ring-track" />
            <circle
              cx="24"
              cy="24"
              r={ringRadius}
              className="date-report__ring-fill"
              strokeDasharray={`${ringDash} ${ringLength}`}
              transform="rotate(-90 24 24)"
            />
          </svg>
          <span className="date-report__score-num">
            <strong>{report.score}</strong>
            <small>/100</small>
          </span>
        </div>
        <div className="date-report__headline">
          <span className="date-report__badge">
            {report.source === "ai" ? (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {report.source === "ai" ? "Rizz AI read" : "Local read"}
          </span>
          <p className="date-report__vibe">{report.vibe}</p>
          <h2 className="date-report__title">{report.title}</h2>
        </div>
      </header>

      <p className="date-report__summary">{report.summary}</p>

      <div className="date-report__stats">
        <span className="date-meta-chip">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          {totalMessages === 0
            ? "No chat messages"
            : `${stats.yourMessages} you · ${stats.theirMessages} them`}
        </span>
        <span className="date-meta-chip">
          <Timer className="h-3.5 w-3.5" aria-hidden="true" />
          {formatDateElapsed(stats.durationSec)}
        </span>
        {mode === "video" && (
          <span className="date-meta-chip">
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            {stats.callConnected ? "Video connected" : "Video didn't connect"}
          </span>
        )}
        {stats.voiceNotes > 0 && (
          <span className="date-meta-chip">
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            {stats.voiceNotes} voice {stats.voiceNotes === 1 ? "note" : "notes"}
          </span>
        )}
      </div>

      {report.highlights.length > 0 && (
        <div className="date-report__quotes">
          <p className="date-report__label">Moments from the date</p>
          {report.highlights.map((quote, index) => (
            <blockquote key={`${quote}-${index}`}>{quote}</blockquote>
          ))}
        </div>
      )}

      <div className="date-report__grid">
        <div className="date-report__block">
          <h3>
            <Check className="h-4 w-4" aria-hidden="true" /> What worked
          </h3>
          <ul>
            {report.whatWorked.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="date-report__block">
          <h3>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" /> Try next time
          </h3>
          <ul>
            {report.doBetter.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="date-report__next">
        <div className="date-report__next-head">
          <p className="date-report__label">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {matched ? "Send this next" : "Take this to your next date"}
          </p>
          {matched && (
            <button
              type="button"
              className="date-report__copy"
              onClick={() => void copyValue("next", report.nextMove)}
              aria-label="Copy next message"
            >
              {copied === "next" ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied === "next" ? "Copied" : "Copy"}
            </button>
          )}
        </div>
        <p className="date-report__next-text">{report.nextMove}</p>
      </div>

      {report.openers.length > 0 && (
        <div className="date-report__openers">
          <p className="date-report__label">
            {matched ? "More lines to send" : "Lines for next time"}
          </p>
          <div className="date-report__opener-list">
            {report.openers.map((opener, index) => {
              const key = `opener-${index}`;
              return (
                <div key={key} className="date-report__opener">
                  <p>{opener}</p>
                  <button
                    type="button"
                    className="date-report__copy date-report__copy--icon"
                    onClick={() => void copyValue(key, opener)}
                    aria-label={`Copy line ${index + 1}`}
                  >
                    {copied === key ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="date-report__fine">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {report.source === "ai"
          ? "Rizz AI read this date once. RIZZ does not store the transcript."
          : "Local read from this date's chat and call signals. Rizz AI was not used."}
      </p>
    </section>
  );
}

export default DateReportCard;
