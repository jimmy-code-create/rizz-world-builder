import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useAuth } from "@/lib/auth";
import { UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  POST_DRAFT_EVENT,
  draftSnippet,
  loadPostDraft,
  type PostDraft,
} from "@/lib/post-draft";
import { openPostComposer, type ComposerOrigin } from "@/lib/composer";

const PLACEHOLDER = "Drop something hot...";
/** The typing hint is a first-visit flourish, not a loop on every return. */
const TYPED_KEY = "rizz:composer-hint-typed";

function viewportBox(rect: DOMRect) {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/**
 * The feed's doorway into the composer.
 *
 * One row, the way Threads' feed opens: the face, the handle, and the prompt on
 * transparent black with a hairline underneath. The prompt types itself out on
 * the first visit of the session and a lime caret settles after it; a saved
 * draft replaces both with "Continue your draft..." in lime. The whole row is
 * the button, and its avatar and text are measured on tap so the composer can
 * fly them into its own header.
 */
export function ComposerTrigger() {
  const { profile } = useAuth();
  const reduced = useReducedMotion() ?? false;
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [typed, setTyped] = useState("");
  const [typingDone, setTypingDone] = useState(false);
  const avatarRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const originRef = useRef<ComposerOrigin | null>(null);

  useEffect(() => {
    const sync = () => setDraft(loadPostDraft());
    sync();
    window.addEventListener(POST_DRAFT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(POST_DRAFT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const hasDraft = Boolean(draftSnippet(draft));

  useEffect(() => {
    if (reduced || hasDraft) {
      setTyped(PLACEHOLDER);
      setTypingDone(true);
      return;
    }
    let seen = false;
    try {
      seen = sessionStorage.getItem(TYPED_KEY) === "1";
    } catch {
      // Private mode: treat every visit as the first one.
    }
    if (seen) {
      setTyped(PLACEHOLDER);
      setTypingDone(true);
      return;
    }
    setTyped("");
    setTypingDone(false);
    let index = 0;
    // About 700ms for the whole line, whatever its length.
    const step = Math.max(24, Math.round(700 / PLACEHOLDER.length));
    const timer = window.setInterval(() => {
      index += 1;
      setTyped(PLACEHOLDER.slice(0, index));
      if (index >= PLACEHOLDER.length) {
        window.clearInterval(timer);
        setTypingDone(true);
        try {
          sessionStorage.setItem(TYPED_KEY, "1");
        } catch {
          // Nothing to remember when storage is unavailable.
        }
      }
    }, step);
    return () => window.clearInterval(timer);
  }, [hasDraft, reduced]);

  /** Measured before the press scale moves the row, so the flight starts true. */
  const measureOrigin = () => {
    const avatar = avatarRef.current?.getBoundingClientRect();
    const text = textRef.current?.getBoundingClientRect();
    originRef.current =
      avatar && text ? { avatar: viewportBox(avatar), text: viewportBox(text) } : null;
  };

  const openComposer = () => {
    // A keyboard activation never fires pointerdown; measure here instead.
    if (!originRef.current) measureOrigin();
    openPostComposer(null, undefined, originRef.current);
    originRef.current = null;
  };

  const handle = profile?.username ? `@${profile.username}` : "you";
  const initial = (profile?.display_name || profile?.username || "?").charAt(0).toUpperCase();
  const showCaret = !hasDraft && typingDone && !reduced;

  return (
    <motion.button
      id="feed-composer"
      data-tour="composer"
      type="button"
      onPointerDown={measureOrigin}
      onClick={openComposer}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      whileTap={reduced ? undefined : "pressed"}
      variants={{ pressed: { scale: 0.98 } }}
      transition={{
        opacity: { duration: reduced ? 0.2 : 0.3, ease: "easeOut" },
        scale: { type: "spring", stiffness: 520, damping: 30 },
      }}
      aria-label={hasDraft ? "Continue your draft" : "Create a post"}
      className="flex min-h-16 w-full items-center gap-3 border-b border-divider bg-transparent px-1 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <motion.span
        ref={avatarRef}
        className="inline-flex shrink-0"
        variants={{ pressed: { scale: 1.06 } }}
        transition={{ type: "spring", stiffness: 600, damping: 18 }}
      >
        <UserAvatar src={profile?.avatar_url} fallback={initial} size="md" />
      </motion.span>

      <span ref={textRef} className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold leading-tight text-foreground">
          {handle}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 flex min-h-5 items-center text-[14px] leading-5",
            hasDraft ? "truncate font-medium text-primary" : "text-muted-foreground",
          )}
        >
          {hasDraft ? (
            "Continue your draft..."
          ) : (
            <>
              <span data-composer-hint className="truncate">
                {typed}
              </span>
              {showCaret && (
                <span
                  className="composer-caret ml-0.5 inline-block h-4 w-[1.5px] shrink-0 rounded-full bg-primary"
                  aria-hidden="true"
                />
              )}
            </>
          )}
        </span>
      </span>
    </motion.button>
  );
}
