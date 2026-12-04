/**
 * The BOT tag beside a bot's display name. Discord's crisp badge: blurple,
 * 10px caps, tight padding and a hairline leading so it never grows the name row.
 */
export function BotBadge({ className = "" }: { className?: string }) {
  return (
    <span
      title="This message was sent by a bot"
      className={`inline-flex shrink-0 items-center rounded bg-surface-3 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wider text-foreground ${className}`}
    >
      BOT
    </span>
  );
}

export default BotBadge;
