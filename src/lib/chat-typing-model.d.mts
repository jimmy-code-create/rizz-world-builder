export const TYPING_KEEPALIVE_MS: number;
export const TYPING_EXPIRES_MS: number;
export function typingLabel(names: readonly string[]): string;
export function activeTypers<T extends { id: string; expiresAt: number }>(entries: T[], now: number, selfId: string): T[];