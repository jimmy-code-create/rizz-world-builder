/**
 * The other person is typing: one small incoming bubble at the left edge of the
 * transcript, with the three dots doing the work a mascot used to do.
 */
export function DmTypingBubble() {
  return (
    <div className="dm-typing-row" role="status" aria-live="polite" aria-label="typing...">
      <div className="dm-typing-bubble">
        <span className="dm-typing-bubble__label">typing</span>
        <span className="dm-typing-bubble__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}
