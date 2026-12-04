/**
 * The feed rules AutoMod can fire, in the words people actually read.
 *
 * The database stores one stable code (`posts.moderation_rule`); every label
 * and fix line lives here, so the removed-post notice, the RIZZ HQ review card
 * and the DM all name the same rule instead of paraphrasing a reason string.
 */
export const AUTOMOD_RULES = {
  no_content: {
    label: "Empty post",
    fix: "Add what you want to say, or attach a photo.",
  },
  symbols_only: {
    label: "No words",
    fix: "Write the story in words — emoji alone give people nothing to reply to.",
  },
  scam_link: {
    label: "Unsafe link",
    fix: "Drop the shortened or invite link and say what you are sharing.",
  },
  too_many_links: {
    label: "Link dump",
    fix: "Keep one link, and say what it is and why it matters.",
  },
  engagement_bait: {
    label: "Engagement bait",
    fix: "Ask a real question or tell the story instead of farming follows.",
  },
  low_effort: {
    label: "Low effort",
    fix: "Write a sentence with something in it — a thought, a moment, a question.",
  },
  mentions_only: {
    label: "Mentions only",
    fix: "Say what you want to say, or send it as a DM.",
  },
  hashtag_wall: {
    label: "Hashtag wall",
    fix: "Keep a couple of tags and write the post itself.",
  },
  shouting: {
    label: "All caps",
    fix: "Write it again in normal case so people can read it.",
  },
  char_spam: {
    label: "Keyboard spam",
    fix: "Replace the repeated characters with the sentence you meant to write.",
  },
  word_repeat: {
    label: "Repeated words",
    fix: "Say it once, with an actual detail.",
  },
  too_short: {
    label: "Too short",
    fix: "Add what happened, what you think, or a photo.",
  },
  duplicate: {
    label: "Duplicate",
    fix: "Post something new — a different photo, angle or thought.",
  },
} as const;

export type AutoModRuleCode = keyof typeof AUTOMOD_RULES;

/** Reads a stored code, ignoring anything this build does not know yet. */
export function automodRuleInfo(code: string | null | undefined) {
  if (!code) return null;
  return AUTOMOD_RULES[code as AutoModRuleCode] ?? null;
}

export function automodRuleLabel(code: string | null | undefined) {
  return automodRuleInfo(code)?.label ?? null;
}
