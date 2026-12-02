import { useState } from "react";
import { isHttpsUrl, type EmbedButton, type EmbedData } from "@/lib/embeds";

const DISCORD_BLURPLE = "#5865F2";

function LinkText({ text }: { text: string }) {
  const parts = text.split(/(https:\/\/[^\s]+)/g);
  if (parts.length === 1) return <InlineMarkdown text={text} />;
  return (
    <>
      {parts.map((part, i) =>
        /^https:\/\/[^\s]+$/.test(part) ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-[#00a8fc] hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {part}
          </a>
        ) : (
          <InlineMarkdown key={i} text={part} />
        ),
      )}
    </>
  );
}

const MARKDOWN_TOKEN = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|~~[^~\n]+~~)/g;

/** The inline markdown Discord renders in embed bodies: bold, italics, code, strikethrough. */
function InlineMarkdown({ text }: { text: string }) {
  const parts = text.split(MARKDOWN_TOKEN);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("__") && part.endsWith("__")) {
          return <u key={i}>{part.slice(2, -2)}</u>;
        }
        if (part.startsWith("~~") && part.endsWith("~~")) {
          return <del key={i}>{part.slice(2, -2)}</del>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={i}
              className="rounded bg-black/30 px-1 py-0.5 font-mono text-[0.92em] text-[#dbdee1]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith("*") && part.endsWith("*")) {
          return <em key={i}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith("_") && part.endsWith("_")) {
          return <em key={i}>{part.slice(1, -1)}</em>;
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function SafeLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (!isHttpsUrl(href)) return <span className={className}>{children}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={className}
    >
      {children}
    </a>
  );
}

/** Discord's footer clock: "Today at 4:20 PM", "Yesterday at …", then a date. */
function formatEmbedTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const now = new Date();
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate());
  const days = Math.round((startOf(now).getTime() - startOf(date).getTime()) / 86_400_000);
  if (days === 0) return `Today at ${time}`;
  if (days === 1) return `Yesterday at ${time}`;
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}

/** Discord sends the colour as a packed integer; the webhook sanitiser sends hex. */
function embedColor(raw: unknown): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return `#${(raw & 0xffffff).toString(16).padStart(6, "0")}`;
  }
  if (typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return DISCORD_BLURPLE;
}

/**
 * A genuine Discord.py embed: a 4px colour rail, author line, linked title,
 * markdown description, inline/block field grid, a corner thumbnail, a
 * full-width image and a footer with its clock — drawn with this app's tokens
 * so it sits in the dark chat surface without looking pasted in.
 */
export function Embed({
  embed,
  onAction,
}: {
  embed: EmbedData;
  /** Wired by chat rows; previews simply render the button inert. */
  onAction?: (button: EmbedButton) => void;
}) {
  const [imageOk, setImageOk] = useState(true);
  const [thumbOk, setThumbOk] = useState(true);
  const [authorIconOk, setAuthorIconOk] = useState(true);
  const accent = embedColor(embed.color);
  const fields = embed.fields ?? [];
  const showThumb = !!embed.thumbnail?.url && isHttpsUrl(embed.thumbnail.url) && thumbOk;
  const showImage = !!embed.image?.url && isHttpsUrl(embed.image.url) && imageOk;
  const showAuthor = !!(embed.author?.name || embed.author?.icon_url);
  const showFooter = !!(embed.footer?.text || embed.footer?.icon_url || embed.timestamp);
  const hasBody = !!(
    embed.title ||
    embed.description ||
    fields.length ||
    embed.button ||
    showFooter
  );

  return (
    <article
      className="w-full max-w-lg overflow-hidden rounded-r-lg border border-white/5 bg-[#2b2d31]/80 dark:bg-[#1e1f22]/90"
      style={{ borderLeft: `4px solid ${accent}` }}
    >
      <div className="p-3.5">
        {showAuthor && (
          <div className="mb-2 flex min-w-0 items-center gap-2">
            {embed.author?.icon_url && isHttpsUrl(embed.author.icon_url) && authorIconOk && (
              <img
                src={embed.author.icon_url}
                alt=""
                loading="lazy"
                className="h-5 w-5 shrink-0 rounded-full object-cover"
                onError={() => setAuthorIconOk(false)}
              />
            )}
            {embed.author?.name &&
              (embed.author.url ? (
                <SafeLink
                  href={embed.author.url}
                  className="truncate text-[13px] font-semibold text-foreground hover:underline"
                >
                  {embed.author.name}
                </SafeLink>
              ) : (
                <span className="truncate text-[13px] font-semibold text-foreground">
                  {embed.author.name}
                </span>
              ))}
          </div>
        )}

        <div className={showThumb ? "flex items-start gap-3" : undefined}>
          <div className="min-w-0 flex-1">
            {embed.title && (
              <p className="font-bold text-[15px] leading-snug text-foreground">
                {embed.url ? (
                  <SafeLink href={embed.url} className="cursor-pointer hover:underline">
                    {embed.title}
                  </SafeLink>
                ) : (
                  embed.title
                )}
              </p>
            )}

            {embed.description && (
              <p className="mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-foreground/90">
                <LinkText text={embed.description} />
              </p>
            )}

            {fields.length > 0 && (
              <div className="my-2 grid grid-cols-2 gap-2.5 md:grid-cols-3">
                {fields.map((field, index) => (
                  <div
                    key={`${field.name}-${index}`}
                    className={field.inline ? "min-w-0" : "col-span-full min-w-0"}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {field.name}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground">
                      <LinkText text={field.value} />
                    </p>
                  </div>
                ))}
              </div>
            )}

            {embed.button && (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onAction?.(embed.button!);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded bg-[#5865F2] px-3 text-[12px] font-semibold text-white transition-[filter,transform] hover:brightness-110 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5865F2]"
                >
                  {embed.button.label || "Say hi"}
                </button>
              </div>
            )}
          </div>

          {showThumb && (
            <img
              src={embed.thumbnail!.url}
              alt=""
              loading="lazy"
              className="h-20 w-20 shrink-0 rounded object-cover"
              onError={() => setThumbOk(false)}
            />
          )}
        </div>

        {hasBody && showFooter && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-muted-foreground">
            {embed.footer?.icon_url && isHttpsUrl(embed.footer.icon_url) && (
              <img
                src={embed.footer.icon_url}
                alt=""
                loading="lazy"
                className="h-4 w-4 rounded-full object-cover"
              />
            )}
            {embed.footer?.text && (
              <span className="min-w-0 truncate text-[12px]">{embed.footer.text}</span>
            )}
            {embed.footer?.text && embed.timestamp && <span aria-hidden>•</span>}
            {embed.timestamp && (
              <time
                dateTime={embed.timestamp}
                title={new Date(embed.timestamp).toLocaleString()}
                className="text-[12px]"
              >
                {formatEmbedTimestamp(embed.timestamp)}
              </time>
            )}
          </div>
        )}
      </div>

      {showImage && (
        <img
          src={embed.image!.url}
          alt=""
          loading="lazy"
          className="max-h-80 w-full rounded-b-[3px] bg-black/20 object-cover"
          onError={() => setImageOk(false)}
        />
      )}
    </article>
  );
}

/** The embed cards under a bot message's text (max 10, enforced server-side). */
export function EmbedList({
  embeds,
  onAction,
}: {
  embeds: EmbedData[] | null | undefined;
  /** Called for card buttons — chat tails wire the wave + profile open. */
  onAction?: (button: EmbedButton, embed: EmbedData) => void;
}) {
  if (!embeds || embeds.length === 0) return null;
  // Stacked, full width, one gap: the cards line up with the message column.
  return (
    <div className="mt-2 flex w-full flex-col gap-2">
      {embeds.slice(0, 10).map((embed, i) => (
        <Embed
          key={i}
          embed={embed}
          onAction={onAction ? (button) => onAction(button, embed) : undefined}
        />
      ))}
    </div>
  );
}
