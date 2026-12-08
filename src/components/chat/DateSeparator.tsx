/**
 * The "Today" / "Yesterday" / "12 March 2026" divider between days of chat.
 *
 * `dayKey` is the grouping primitive: two messages belong to the same day when
 * their *local* year/month/day match, which is what a reader means by "day" —
 * comparing ISO strings would split a conversation at UTC midnight instead.
 */
export function dayKey(value: string | number | Date): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Midnight-relative label, falling back to a short absolute date. */
export function formatDayLabel(value: string | number | Date, now: Date = new Date()): string {
  const date = new Date(value);
  if (dayKey(date) === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return "Yesterday";

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/**
 * A quiet day marker: centred, uppercase, tracked, no rules either side. When
 * the caller knows the first message's clock, it reads like the Instagram DM
 * stamp — "YESTERDAY 9:02 PM" — instead of a floating chapter heading.
 */
export function DateSeparator({
  date,
  time,
}: {
  date: string | number | Date;
  time?: string;
}) {
  const label = formatDayLabel(date);
  const stamp = time ? `${label} ${time}` : label;
  return (
    <div className="chat-date-separator" role="separator" aria-label={stamp}>
      <span className="chat-date-separator__label">{stamp}</span>
    </div>
  );
}
