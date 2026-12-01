import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { TypingMascot } from "@/components/chat/TypingMascot";
import { typingLabel } from "@/lib/chat-typing-model.mjs";

export function TypingDots() {
  return <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>;
}

export function TypingIndicator({ names }: { names: readonly string[] }) {
  const reduced = useReducedMotion();
  return (
    <div className="typing-slot" role="status" aria-live="polite" aria-atomic="true">
      <AnimatePresence initial={false}>
        {names.length > 0 && (
          <motion.div
            key="typing"
            className="typing-pill"
            initial={{ opacity: 0, y: reduced ? 0 : 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : 3 }}
            transition={{ duration: reduced ? 0 : 0.16 }}
          >
            <TypingMascot size={30} />
            <span className="min-w-0 truncate text-xs text-muted-foreground">{typingLabel(names)}</span>
            <TypingDots />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}