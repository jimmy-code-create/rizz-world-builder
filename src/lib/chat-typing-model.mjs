export const TYPING_KEEPALIVE_MS = 1500;
export const TYPING_EXPIRES_MS = 4500;

export function typingLabel(names) {
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return `${names.length} people are typing…`;
}

export function activeTypers(entries, now, selfId) {
  return entries.filter((entry) => entry.id !== selfId && entry.expiresAt > now);
}