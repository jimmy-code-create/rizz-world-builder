/**
 * One status composer lives in the shell; every surface (your profile, the
 * account menu, the DM list's "you" row) just asks for it by event instead of
 * mounting a second copy.
 */
const EVENT = "rizz:open-status-composer";

export function openStatusComposer() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EVENT));
}

export function onOpenStatusComposer(handler: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
