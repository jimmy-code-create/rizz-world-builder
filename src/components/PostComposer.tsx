import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BarChart3,
  Check,
  FileText,
  Globe,
  ImagePlay,
  ImagePlus,
  Loader2,
  Lock,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Smile,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { UserAvatar } from "@/components/ui/avatar";
import { ComposerInput, type ComposerInputHandle } from "@/components/chat/ComposerInput";
import { GifPicker } from "@/components/GifPicker";
import { MentionAutocomplete, replaceMention } from "@/components/MentionAutocomplete";
import { QuoteEmbed } from "@/components/post/QuoteEmbed";
import { PostMusicPill } from "@/components/post/PostMusicPill";
import { PostPhotoRail } from "@/components/post/PostPhotoRail";
import { MAX_POST_IMAGES, validatePostImages } from "@/lib/post-quality";
import { createPostThread } from "@/lib/posts";
import { searchMusic, type PostMusic } from "@/lib/post-music";
import { clearPostDraft, loadPostDraft, savePostDraft, type PostDraftPoll } from "@/lib/post-draft";
import { useAvailableEmojis } from "@/lib/emoji-available";
import { confettiBurst } from "@/lib/confetti";
import { toast } from "@/lib/toast";
import { tf, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CloseButton } from "@/components/ui/close-button";
import type { ComposerIntent, ComposerOrigin } from "@/lib/composer";

type AttachedImage = { id: string; file: File; preview: string };

type ComposerPart = {
  id: string;
  caption: string;
  images: AttachedImage[];
  poll: PostDraftPoll | null;
  music: PostMusic | null;
};

const MAX_THREAD_PARTS = 10;
const DURATIONS = [
  { hours: 6, label: "6h" },
  { hours: 24, label: "1d" },
  { hours: 72, label: "3d" },
  { hours: 168, label: "1w" },
] as const;

let partSeed = 0;
function newPartId() {
  partSeed += 1;
  return `part-${Date.now().toString(36)}-${partSeed}`;
}

function blankPart(id = newPartId()): ComposerPart {
  return { id, caption: "", images: [], poll: null, music: null };
}

function blankPoll(): PostDraftPoll {
  return { question: "", options: ["", ""], hours: 24 };
}

function partHasContent(part: ComposerPart): boolean {
  return Boolean(part.caption.trim() || part.images.length || part.poll || part.music);
}

function pollIsComplete(poll: PostDraftPoll | null): boolean {
  if (!poll) return true;
  return Boolean(
    poll.question.trim() && poll.options.filter((option) => option.trim()).length >= 2,
  );
}

function partIsValid(part: ComposerPart): boolean {
  if (!pollIsComplete(part.poll)) return false;
  return Boolean(part.caption.trim() || part.images.length || part.music || part.poll);
}

function durationLabel(hours: number): string {
  return DURATIONS.find((option) => option.hours === hours)?.label ?? "1d";
}

function wantsReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The transform that makes an element look like it is sitting on `from`. */
function flipKeyframe(from: ComposerOrigin["avatar"], rect: DOMRect): string {
  const scaleX = from.width / Math.max(1, rect.width);
  const scaleY = from.height / Math.max(1, rect.height);
  return `translate(${from.left - rect.left}px, ${from.top - rect.top}px) scale(${scaleX}, ${scaleY})`;
}

/**
 * Shared-element FLIP between the feed row and the composer header.
 *
 * `in` starts on the row's box and lands on the header's own layout; `out`
 * plays that backwards and holds the last frame until the dialog unmounts.
 */
function runFlip(
  element: HTMLElement | null,
  from: ComposerOrigin["avatar"] | undefined,
  direction: "in" | "out",
  onFinish?: () => void,
): Animation | null {
  if (!element || !from) {
    onFinish?.();
    return null;
  }
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    onFinish?.();
    return null;
  }
  element.style.transformOrigin = "top left";
  const atFeed = flipKeyframe(from, rect);
  const frames =
    direction === "in"
      ? [{ transform: atFeed }, { transform: "none" }]
      : [{ transform: "none" }, { transform: atFeed }];
  const animation = element.animate(frames, {
    duration: 320,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    fill: direction === "out" ? "forwards" : "none",
  });
  if (onFinish) animation.onfinish = () => onFinish();
  return animation;
}

/**
 * The post composer, full screen.
 *
 * A draft-first surface: the caption, a thread of follow-ups, photos, polls,
 * a song and the audience all survive closing the sheet. Publishing is one
 * transaction from the reader's point of view — a thread that fails halfway
 * is rolled back instead of leaving half a story in the feed.
 */
export function PostComposer({
  open,
  onOpenChange,
  quoteId: requestedQuoteId = null,
  intent = null,
  origin = null,
  onPosted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId?: string | null;
  intent?: ComposerIntent;
  /** The feed row the composer was opened from, for the shared-element move. */
  origin?: ComposerOrigin | null;
  onPosted?: () => void;
}) {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const { t } = useI18n();

  const [parts, setParts] = useState<ComposerPart[]>(() => [blankPart()]);
  const [visibility, setVisibility] = useState<"public" | "close_friends">("public");
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [activePartId, setActivePartId] = useState<string | null>(null);
  const [caretByPart, setCaretByPart] = useState<Record<string, number>>({});
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicPartId, setMusicPartId] = useState<string | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [gifTab, setGifTab] = useState<"emoji" | "gifs">("gifs");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [closeSheetOpen, setCloseSheetOpen] = useState(false);
  const [durationPartId, setDurationPartId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);
  const [progress, setProgress] = useState<{
    partIndex: number;
    total: number;
    stage: "uploading" | "saving";
  } | null>(null);

  const [musicTerm, setMusicTerm] = useState("");
  const [musicResults, setMusicResults] = useState<PostMusic[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);

  const postButtonRef = useRef<HTMLButtonElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const inputRefs = useRef(new Map<string, ComposerInputHandle | null>());
  const previewUrls = useRef(new Set<string>());
  const partsRef = useRef(parts);
  const hydratedForOpen = useRef(false);
  const intentHandled = useRef(false);
  const published = useRef(false);
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const headerAvatarRef = useRef<HTMLSpanElement | null>(null);
  const headerIdentityRef = useRef<HTMLDivElement | null>(null);
  const closingWithFlip = useRef(false);

  partsRef.current = parts;

  const activePart = useMemo(
    () => parts.find((part) => part.id === activePartId) ?? parts[0] ?? null,
    [parts, activePartId],
  );
  const emoji = useAvailableEmojis();
  const emojiUrlById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of emoji.data?.private ?? []) map.set(item.id, item.url);
    for (const realm of emoji.data?.realms ?? []) {
      for (const item of realm.emojis ?? []) map.set(item.id, item.url);
    }
    return map;
  }, [emoji.data]);

  const hasContent = parts.some(partHasContent) || Boolean(quoteId);
  const canPost = Boolean(quoteId) || parts.some(partIsValid);
  const longestCaption = parts.reduce((longest, part) => Math.max(longest, part.caption.length), 0);
  const ringVisible = longestCaption >= 1600;
  const ringProgress = Math.min(1, longestCaption / 2000);

  const publish = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to post");
      const clean = parts.filter(partHasContent);
      if (!clean.length && !quoteId) {
        throw new Error("Write something, add a photo, a song or a poll before posting");
      }
      for (const part of clean) {
        if (part.poll) {
          const options = part.poll.options.map((option) => option.trim()).filter(Boolean);
          if (options.length < 2) throw new Error("Every poll needs at least 2 options");
        }
      }
      const publishable = clean.length ? clean : [{ ...blankPart(), poll: null, music: null }];
      return createPostThread({
        authorId: user.id,
        visibility,
        quotePostId: quoteId,
        parts: publishable.map((part) => ({
          caption: part.caption,
          files: part.images.map((image) => image.file),
          music: part.music,
          poll: part.poll
            ? {
                question: part.poll.question,
                options: part.poll.options.map((option) => option.trim()).filter(Boolean),
                hours: part.poll.hours,
              }
            : null,
        })),
        onProgress: (partIndex, total, stage) => setProgress({ partIndex, total, stage }),
      });
    },
    onSuccess: (rows) => {
      published.current = true;
      const button = postButtonRef.current?.getBoundingClientRect();
      const removed = rows.some((row) => row.moderation_status === "removed");
      clearPostDraft();
      clearMediaUrls();
      setParts([blankPart()]);
      setQuoteId(null);
      setVisibility("public");
      setMusicOpen(false);
      setGifOpen(false);
      setAudienceOpen(false);
      setMoreOpen(false);
      setCloseSheetOpen(false);
      setDurationPartId(null);
      setProgress(null);
      setSavedAt(null);
      closeWithFlip(() => {
        onOpenChange(false);
        onPosted?.();
      });
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["user-posts"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["dm-threads"] });
      if (removed) {
        toast.error("Part of this drop was removed — RIZZ Official sent you the reason.");
        return;
      }
      toast.success(
        rows.length > 1 ? `Thread posted — ${rows.length} drops ✨` : "Posted to RIZZ ✨",
      );
      confettiBurst(
        button ? button.left + button.width / 2 : undefined,
        button ? button.top : undefined,
      );
    },
    onError: (error: Error) => {
      setProgress(null);
      toast.error(error.message);
    },
  });

  const publishing = publish.isPending;

  function clearMediaUrls() {
    for (const url of previewUrls.current) URL.revokeObjectURL(url);
    previewUrls.current.clear();
  }

  function persistNow() {
    savePostDraft({
      parts: partsRef.current.map((part) => ({
        caption: part.caption,
        poll: part.poll,
        music: part.music,
      })),
      visibility,
      quoteId,
    });
  }

  function closePanels() {
    setMusicOpen(false);
    setGifOpen(false);
    setAudienceOpen(false);
    setMoreOpen(false);
    setDurationPartId(null);
  }

  function saveDraftNow() {
    persistNow();
    setSavedAt(Date.now());
  }

  function requestClose() {
    if (publishing) return;
    closePanels();
    if (hasContent) {
      // Never throw away a half-written drop without asking. The prompt is a
      // bottom sheet over the composer, so Keep writing returns to the exact
      // caret and photos the writer left behind.
      setCloseSheetOpen(true);
      return;
    }
    persistNow();
    setProgress(null);
    closeWithFlip(() => onOpenChange(false));
  }

  /**
   * Plays the row's motion backwards before the dialog leaves. The dialog stays
   * open while the avatar and identity travel, so the panel cannot slide away
   * underneath them.
   */
  function closeWithFlip(done: () => void) {
    if (closingWithFlip.current) return;
    const avatar = headerAvatarRef.current;
    const identity = headerIdentityRef.current;
    if (!origin || !avatar || wantsReducedMotion()) {
      done();
      return;
    }
    closingWithFlip.current = true;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      done();
      window.setTimeout(() => {
        closingWithFlip.current = false;
      }, 60);
    };
    // A backgrounded tab that never paints the end still closes.
    const guard = window.setTimeout(finish, 380);
    const animation = runFlip(avatar, origin.avatar, "out", () => {
      window.clearTimeout(guard);
      finish();
    });
    runFlip(identity, origin.text, "out");
    if (!animation) {
      window.clearTimeout(guard);
      finish();
    }
  }

  function saveDraftAndClose() {
    persistNow();
    setCloseSheetOpen(false);
    setProgress(null);
    closeWithFlip(() => onOpenChange(false));
  }

  function discardDraftAndClose() {
    setCloseSheetOpen(false);
    clearPostDraft();
    clearMediaUrls();
    setParts([blankPart()]);
    setQuoteId(null);
    setVisibility("public");
    setActivePartId(null);
    setProgress(null);
    setSavedAt(null);
    closeWithFlip(() => onOpenChange(false));
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }
    requestClose();
  }

  // Fresh open: restore the draft, then the intent that opened it.
  useEffect(() => {
    if (!open) {
      hydratedForOpen.current = false;
      return;
    }
    if (hydratedForOpen.current) return;
    hydratedForOpen.current = true;
    published.current = false;
    publish.reset();
    // A composer reopened in the same session already holds the live draft,
    // photos included. Only a fresh mount (or an emptied composer) reads the
    // text-only copy from localStorage.
    const hasSessionContent = partsRef.current.some(partHasContent);
    const draft = hasSessionContent ? null : loadPostDraft();
    if (draft) {
      setParts(
        draft.parts.map((part) => ({
          id: newPartId(),
          caption: part.caption,
          images: [],
          poll: part.poll,
          music: part.music,
        })),
      );
      setVisibility(draft.visibility);
      setQuoteId(draft.quoteId);
    } else {
      setParts([blankPart()]);
      setVisibility("public");
      setQuoteId(null);
    }
    setActivePartId(null);
    setMusicOpen(false);
    setGifOpen(false);
    setAudienceOpen(false);
    setMoreOpen(false);
    setCloseSheetOpen(false);
    setDurationPartId(null);
    setProgress(null);
    setSavedAt(null);
    window.setTimeout(() => {
      const first = partsRef.current[0]?.id;
      inputRefs.current.get(first ?? "")?.focus();
    }, 90);
    // publish is stable for the mutation's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // A quote target chosen from a post's menu is stronger than the saved draft.
  useEffect(() => {
    if (!open || !requestedQuoteId) return;
    setQuoteId(requestedQuoteId);
  }, [open, requestedQuoteId]);

  // Quick actions from the feed doorway open the matching tool, once per open.
  useEffect(() => {
    if (!open) {
      intentHandled.current = false;
      return;
    }
    if (!intent || intentHandled.current) return;
    intentHandled.current = true;
    if (intent === "thread") {
      setParts((current) =>
        current.length >= MAX_THREAD_PARTS ? current : [...current, blankPart()],
      );
    } else if (intent === "poll") {
      setParts((current) =>
        current.map((part, index) =>
          index === 0 && !part.poll ? { ...part, poll: blankPoll() } : part,
        ),
      );
      window.setTimeout(() => {
        document.getElementById("composer-poll-question")?.focus();
      }, 120);
    } else if (intent === "music") {
      const target =
        partsRef.current.find((part) => part.id === activePartId)?.id ??
        partsRef.current[0]?.id ??
        null;
      setMusicPartId(target);
      setMusicOpen(true);
    } else if (intent === "photo") {
      window.setTimeout(() => fileRef.current?.click(), 180);
    }
  }, [open, intent, activePartId]);

  // Debounced draft autosave.
  useEffect(() => {
    if (!open || published.current) return;
    setSavedAt(null);
    const id = window.setTimeout(() => {
      savePostDraft({
        parts: parts.map((part) => ({
          caption: part.caption,
          poll: part.poll,
          music: part.music,
        })),
        visibility,
        quoteId,
      });
      setSavedAt(Date.now());
    }, 550);
    return () => window.clearTimeout(id);
  }, [open, parts, visibility, quoteId]);

  // "Saved" is a whisper, not a status bar: one second, then gone.
  useEffect(() => {
    if (!savedAt) return;
    const id = window.setTimeout(() => setSavedAt(null), 1000);
    return () => window.clearTimeout(id);
  }, [savedAt]);

  // Shared-element open: the feed row's avatar and text fly into the header.
  useLayoutEffect(() => {
    if (!open || !origin || wantsReducedMotion()) return;
    const animations = [
      runFlip(headerAvatarRef.current, origin.avatar, "in"),
      runFlip(headerIdentityRef.current, origin.text, "in"),
    ].filter((animation): animation is Animation => Boolean(animation));
    return () => animations.forEach((animation) => animation.cancel());
  }, [open, origin]);

  // The keyboard comes up once the motion has landed, not during it. A tool
  // intent owns its own focus (a poll question, a photo picker), so it is left
  // alone.
  useEffect(() => {
    if (!open || intent) return;
    const delay = origin && !wantsReducedMotion() ? 330 : 60;
    const timer = window.setTimeout(() => {
      const first = partsRef.current[0];
      if (first) inputRefs.current.get(first.id)?.focus();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [open, origin, intent]);

  // Keep the composer above the on-screen keyboard. visualViewport is the only
  // measurement that shrinks on iOS; dvh is the fallback everywhere else.
  useEffect(() => {
    if (!open) return;
    const vv = window.visualViewport;
    const update = () => {
      if (vv) setViewport({ height: vv.height, top: vv.offsetTop });
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  // Music search: debounced, abortable, and seeded with a real starting rack.
  useEffect(() => {
    if (!open || !musicOpen) return;
    const ctrl = new AbortController();
    const id = window.setTimeout(
      async () => {
        setMusicLoading(true);
        setMusicError(null);
        try {
          const results = await searchMusic(musicTerm.trim() || "top hits", ctrl.signal);
          if (!ctrl.signal.aborted) setMusicResults(results);
        } catch (error) {
          if (!ctrl.signal.aborted) {
            setMusicError(error instanceof Error ? error.message : "Music search failed");
          }
        } finally {
          if (!ctrl.signal.aborted) setMusicLoading(false);
        }
      },
      musicTerm.trim() ? 320 : 0,
    );
    return () => {
      window.clearTimeout(id);
      ctrl.abort();
    };
  }, [open, musicOpen, musicTerm]);

  useEffect(() => {
    if (musicOpen) return;
    previewAudio.current?.pause();
    setPreviewing(null);
  }, [musicOpen]);

  const sheetOpen =
    musicOpen || audienceOpen || moreOpen || closeSheetOpen || durationPartId !== null;

  // Escape closes the top sheet first; only a composer with no sheet open asks
  // what to do with the draft.
  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMusicOpen(false);
      setAudienceOpen(false);
      setMoreOpen(false);
      setCloseSheetOpen(false);
      setDurationPartId(null);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [sheetOpen]);

  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      previewAudio.current?.pause();
    };
  }, []);

  function togglePreview(music: PostMusic) {
    if (previewing === music.previewUrl) {
      previewAudio.current?.pause();
      setPreviewing(null);
      return;
    }
    if (!previewAudio.current) previewAudio.current = new Audio();
    previewAudio.current.src = music.previewUrl;
    void previewAudio.current.play().then(
      () => setPreviewing(music.previewUrl),
      () => toast.error("That preview cannot play here"),
    );
  }

  function updatePart(id: string, patch: Partial<ComposerPart>) {
    setParts((current) => current.map((part) => (part.id === id ? { ...part, ...patch } : part)));
  }

  function addImages(fileList: File[], targetId?: string | null) {
    const id = targetId ?? activePart.id;
    const files = fileList.filter((file) => file.type.startsWith("image/"));
    if (!id || !files.length) {
      if (fileList.length) toast.error("Choose image files for a photo post.");
      return;
    }
    const part = partsRef.current.find((item) => item.id === id);
    if (!part) return;
    try {
      validatePostImages([...part.images.map((image) => image.file), ...files]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Those photos cannot be attached");
      return;
    }
    const added = files.map((file) => {
      const preview = URL.createObjectURL(file);
      previewUrls.current.add(preview);
      return { id: newPartId(), file, preview };
    });
    updatePart(id, { images: [...part.images, ...added] });
    setActivePartId(id);
  }

  function removeImage(partId: string, image: AttachedImage) {
    URL.revokeObjectURL(image.preview);
    previewUrls.current.delete(image.preview);
    setParts((current) =>
      current.map((part) =>
        part.id === partId
          ? { ...part, images: part.images.filter((item) => item.id !== image.id) }
          : part,
      ),
    );
  }

  function insertPickerMarker(marker: string) {
    const partId = activePart?.id ?? partsRef.current[0]?.id;
    if (!partId) return;
    const input = inputRefs.current.get(partId);
    const parsed = /^<(a?):([A-Za-z0-9_]+):([0-9a-fA-F-]{36})>$/.exec(marker);
    if (parsed) {
      input?.insertEmoji(marker, {
        animated: parsed[1] === "a",
        name: parsed[2],
        id: parsed[3],
        token: marker,
      });
    } else if (input) {
      input.insertText(marker);
    } else {
      const part = partsRef.current.find((item) => item.id === partId);
      if (part) {
        updatePart(partId, {
          caption: `${part.caption}${part.caption ? " " : ""}${marker}`,
        });
      }
    }
    if (input) {
      const next = input.getValue();
      updatePart(partId, { caption: next });
    }
  }

  function chooseMusic(music: PostMusic) {
    const id = musicPartId ?? activePart?.id ?? partsRef.current[0]?.id;
    if (!id) return;
    updatePart(id, { music });
    setMusicOpen(false);
    setMusicPartId(null);
    setMusicTerm("");
    toast.success(`Attached “${music.title}”`);
  }

  function pickMention(part: ComposerPart, username: string) {
    const caret = caretByPart[part.id] ?? part.caption.length;
    const { value, caret: nextCaret } = replaceMention(part.caption, caret, username);
    updatePart(part.id, { caption: value });
    setCaretByPart((current) => ({ ...current, [part.id]: nextCaret }));
    window.requestAnimationFrame(() => {
      const input = inputRefs.current.get(part.id);
      input?.focus();
      input?.setSelection(nextCaret);
    });
  }

  function togglePoll(part: ComposerPart) {
    updatePart(part.id, { poll: part.poll ? null : blankPoll() });
    if (!part.poll) {
      window.setTimeout(() => {
        document.getElementById("composer-poll-question")?.focus();
      }, 90);
    }
  }

  function toggleMusicPanel() {
    if (!activePart) return;
    setAudienceOpen(false);
    setMoreOpen(false);
    setDurationPartId(null);
    setMusicPartId(activePart.id);
    setMusicOpen((current) => !current);
  }

  function openPicker(tab: "emoji" | "gifs") {
    setMusicOpen(false);
    setAudienceOpen(false);
    setMoreOpen(false);
    setDurationPartId(null);
    setGifTab(tab);
    setGifOpen(true);
  }

  const initial = (profile?.display_name || profile?.username || "?").charAt(0).toUpperCase();
  const durationPart = durationPartId ? parts.find((part) => part.id === durationPartId) : null;
  const musicTarget = parts.find((part) => part.id === musicPartId) ?? activePart;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="post-composer-overlay fixed inset-0 z-[90] bg-overlay/90" />
        <DialogPrimitive.Content
          aria-busy={publishing}
          onOpenAutoFocus={(event) => event.preventDefault()}
          style={
            viewport ? { height: viewport.height, top: viewport.top, bottom: "auto" } : undefined
          }
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              if (!publishing && canPost) publish.mutate();
            }
          }}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files")) event.preventDefault();
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.files.length) return;
            event.preventDefault();
            if (!publishing) addImages(Array.from(event.dataTransfer.files));
          }}
          className={cn(
            "post-composer-panel fixed inset-0 z-[100] flex h-[100dvh] w-full flex-col overflow-hidden bg-background text-foreground outline-none",
            origin && "composer-from-feed",
          )}
        >
          <header className="relative flex shrink-0 items-center justify-between px-2 pb-2 pt-[max(env(safe-area-inset-top),0.5rem)]">
            <CloseButton
              onClick={requestClose}
              disabled={publishing}
              aria-label="Close composer"
              className="text-foreground/80"
            />
            <DialogPrimitive.Title className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display text-[17px] font-bold">
              New drop
            </DialogPrimitive.Title>
            <div className="flex items-center">
              <ComposerIcon label="Save draft" disabled={publishing} onClick={saveDraftNow}>
                <FileText aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              </ComposerIcon>
              <ComposerIcon
                label="More options"
                disabled={publishing}
                onClick={() => {
                  setMusicOpen(false);
                  setAudienceOpen(false);
                  setDurationPartId(null);
                  setMoreOpen(true);
                }}
              >
                <MoreHorizontal aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              </ComposerIcon>
            </div>
          </header>

          <DialogPrimitive.Description className="sr-only">
            Write a post, add photos, a song or a poll. The audience picker controls who can see it.
          </DialogPrimitive.Description>

          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-[620px] px-4 pb-6 pt-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                aria-label="Attach photos"
                onChange={(event) => {
                  addImages(Array.from(event.target.files ?? []));
                  event.currentTarget.value = "";
                }}
              />

              <div className="flex gap-3">
                <span ref={headerAvatarRef} className="mt-0.5 inline-flex shrink-0">
                  <UserAvatar src={profile?.avatar_url} fallback={initial} size="md" />
                </span>

                <div className="min-w-0 flex-1">
                  <div ref={headerIdentityRef} className="min-w-0">
                    <p className="truncate text-[15px] font-bold leading-tight">
                      @{profile?.username || "you"}
                    </p>
                    <button
                    type="button"
                    disabled={publishing}
                    onClick={() => {
                      setMusicOpen(false);
                      setMoreOpen(false);
                      setDurationPartId(null);
                      setAudienceOpen(true);
                    }}
                    aria-label={t("audience_toggle")}
                    aria-haspopup="dialog"
                    className="relative mt-1 flex h-8 shrink-0 items-center gap-1 rounded-full border border-divider px-2.5 text-[12px] font-medium text-muted-foreground before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:text-foreground disabled:opacity-40"
                  >
                    {visibility === "close_friends" ? (
                      <Lock aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <Globe aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                      {visibility === "close_friends" ? t("audience_close") : t("audience_everyone")}
                    </button>
                  </div>

                  <div className="mt-1">
                    {parts.map((part, index) => {
                      const active = activePart?.id === part.id;
                      return (
                        <div key={part.id} className={cn(index > 0 && "mt-5")}>
                          <div className="relative">
                            <ComposerInput
                              ref={(handle) => {
                                if (handle) inputRefs.current.set(part.id, handle);
                                else inputRefs.current.delete(part.id);
                              }}
                              value={part.caption}
                              onChange={(next, caret) => {
                                setActivePartId(part.id);
                                setCaretByPart((current) => ({
                                  ...current,
                                  [part.id]: caret,
                                }));
                                updatePart(part.id, { caption: next });
                              }}
                              onKeyUp={() =>
                                setCaretByPart((current) => ({
                                  ...current,
                                  [part.id]: inputRefs.current.get(part.id)?.getCaret() ?? 0,
                                }))
                              }
                              onClick={() => {
                                setActivePartId(part.id);
                                setCaretByPart((current) => ({
                                  ...current,
                                  [part.id]: inputRefs.current.get(part.id)?.getCaret() ?? 0,
                                }));
                              }}
                              onFocus={() => setActivePartId(part.id)}
                              onPasteFiles={(files) => addImages(files, part.id)}
                              resolveEmoji={(split) => emojiUrlById.get(split.id) ?? null}
                              maxLength={2000}
                              enterKeyHint="enter"
                              ariaLabel={index === 0 ? "Post text" : `Post text ${index + 1}`}
                              placeholder={
                                index === 0 ? "Drop something hot..." : "Continue the post…"
                              }
                              style={{ caretColor: "var(--primary)" }}
                              className={cn(
                                "min-h-[88px] whitespace-pre-wrap break-words border-0 bg-transparent px-0 py-0 text-[20px] leading-[1.35] outline-none ring-0 focus-visible:ring-0",
                                index > 0 && "min-h-[64px]",
                                "placeholder:text-muted-foreground/60",
                              )}
                            />
                            {active && (
                              <MentionAutocomplete
                                value={part.caption}
                                caret={caretByPart[part.id] ?? 0}
                                onPick={(username) => pickMention(part, username)}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="-ml-2 mt-1 flex items-center gap-0.5">
                    <ComposerIcon
                      label="Add photos"
                      active={Boolean(activePart?.images.length)}
                      disabled={
                        publishing || !activePart || activePart.images.length >= MAX_POST_IMAGES
                      }
                      onClick={() => {
                        if (!activePart) return;
                        setActivePartId(activePart.id);
                        fileRef.current?.click();
                      }}
                    >
                      <ImagePlus aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                    </ComposerIcon>
                    <ComposerIcon
                      label="Add a GIF or video"
                      active={gifOpen && gifTab === "gifs"}
                      disabled={publishing}
                      onClick={() => openPicker("gifs")}
                    >
                      <ImagePlay aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                    </ComposerIcon>
                    <ComposerIcon
                      label="Add emoji"
                      active={gifOpen && gifTab === "emoji"}
                      disabled={publishing}
                      onClick={() => openPicker("emoji")}
                    >
                      <Smile aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                    </ComposerIcon>
                    <ComposerIcon
                      label={activePart?.music ? "Change song" : "Add music"}
                      active={musicOpen || Boolean(activePart?.music)}
                      disabled={publishing}
                      onClick={toggleMusicPanel}
                    >
                      <Music2 aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                    </ComposerIcon>
                    <ComposerIcon
                      label={activePart?.poll ? "Remove poll" : "Add poll"}
                      active={Boolean(activePart?.poll)}
                      disabled={publishing}
                      onClick={() => {
                        if (activePart) togglePoll(activePart);
                      }}
                    >
                      <BarChart3 aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                    </ComposerIcon>
                  </div>

                  {parts.map((part, index) => (
                    <div key={`${part.id}-attachments`}>
                      {part.music && (
                        <PostMusicPill
                          music={part.music}
                          className="mt-2"
                          onRemove={
                            publishing ? undefined : () => updatePart(part.id, { music: null })
                          }
                        />
                      )}

                      {part.images.length > 0 && (
                        <PostPhotoRail
                          items={part.images.map((image, imageIndex) => ({
                            id: image.id,
                            src: image.preview,
                            alt: `Photo ${imageIndex + 1}`,
                          }))}
                          onRemove={
                            publishing
                              ? undefined
                              : (item) => {
                                  const image = part.images.find(
                                    (candidate) => candidate.id === item.id,
                                  );
                                  if (image) removeImage(part.id, image);
                                }
                          }
                          label="Attached photos"
                          className="mt-2 -mr-4 pl-0 pr-4"
                        />
                      )}

                      {part.poll && (
                        <ComposerPoll
                          poll={part.poll}
                          disabled={publishing}
                          questionId={index === 0 ? "composer-poll-question" : undefined}
                          onChange={(poll) => updatePart(part.id, { poll })}
                          onRemove={() => updatePart(part.id, { poll: null })}
                          onChooseDuration={() => setDurationPartId(part.id)}
                        />
                      )}
                    </div>
                  ))}

                  {quoteId && (
                    <div className="relative mt-3">
                      <QuoteEmbed postId={quoteId} />
                      <button
                        type="button"
                        onClick={() => setQuoteId(null)}
                        disabled={publishing}
                        aria-label="Remove quoted post"
                        className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full text-media-text"
                      >
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-overlay/75">
                          <X aria-hidden className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <footer className="shrink-0 bg-background px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3">
            <div className="mx-auto flex w-full max-w-[620px] items-center gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {ringVisible && (
                  <CharacterRing progress={ringProgress} remaining={2000 - longestCaption} />
                )}
                {savedAt && (
                  <span className="truncate text-[11px] font-medium text-muted-foreground">
                    Saved
                  </span>
                )}
              </div>
              <button
                ref={postButtonRef}
                type="button"
                onClick={() => publish.mutate()}
                disabled={publishing || !canPost}
                className={cn(
                  "grid h-11 min-h-[44px] min-w-[88px] place-items-center rounded-full px-5 text-[15px] font-bold",
                  canPost
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface-2 text-muted-foreground",
                  "disabled:cursor-not-allowed",
                )}
              >
                {publishing ? (
                  <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" />
                ) : (
                  "Post"
                )}
              </button>
            </div>
          </footer>

          <GifPicker
            key={gifTab}
            hideTrigger
            initialTab={gifTab}
            open={gifOpen}
            onOpenChange={setGifOpen}
            onSelect={insertPickerMarker}
          />

          <ComposerSheet
            open={audienceOpen}
            onClose={() => setAudienceOpen(false)}
            title="Who can see this?"
          >
            <div className="space-y-1 pb-2">
              <ComposerSheetRow
                label={t("audience_everyone")}
                description="Anyone on RIZZ can see this drop."
                icon={<Globe aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
                selected={visibility === "public"}
                onClick={() => {
                  setVisibility("public");
                  setAudienceOpen(false);
                }}
              />
              <ComposerSheetRow
                label={t("audience_close")}
                description="Only your close friends list."
                icon={<Lock aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
                selected={visibility === "close_friends"}
                onClick={() => {
                  setVisibility("close_friends");
                  setAudienceOpen(false);
                }}
              />
            </div>
          </ComposerSheet>

          <ComposerSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Post options">
            <div className="space-y-1 pb-2">
              <ComposerSheetRow
                label="Save draft"
                icon={<FileText aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
                onClick={() => {
                  saveDraftNow();
                  setMoreOpen(false);
                }}
              />
              <ComposerSheetRow
                label="Discard draft"
                icon={<X aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
                danger
                onClick={() => {
                  setMoreOpen(false);
                  setCloseSheetOpen(true);
                }}
              />
            </div>
          </ComposerSheet>

          <ComposerSheet
            open={closeSheetOpen}
            onClose={() => setCloseSheetOpen(false)}
            title="Save this drop?"
          >
            <div className="space-y-1 pb-2">
              <ComposerSheetRow label="Save draft" onClick={saveDraftAndClose} />
              <ComposerSheetRow label="Discard" danger onClick={discardDraftAndClose} />
              <ComposerSheetRow label="Keep writing" onClick={() => setCloseSheetOpen(false)} />
            </div>
          </ComposerSheet>

          <ComposerSheet
            open={musicOpen}
            onClose={() => setMusicOpen(false)}
            title="Add music"
            className="max-h-[82%]"
          >
            <label className="flex min-h-11 items-center gap-2 rounded-full border border-divider px-4">
              <Search aria-hidden className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              <input
                autoFocus
                value={musicTerm}
                onChange={(event) => setMusicTerm(event.target.value)}
                placeholder="Search songs or artists"
                aria-label="Search songs or artists"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
              />
              {musicLoading && (
                <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </label>

            <div className="mt-2">
              {musicError && <p className="px-2 py-4 text-[14px] text-danger">{musicError}</p>}
              {!musicError && !musicLoading && musicResults.length === 0 && (
                <p className="px-2 py-4 text-[14px] text-muted-foreground">No songs found.</p>
              )}
              {musicResults.map((music) => {
                const selected = musicTarget?.music?.previewUrl === music.previewUrl;
                return (
                  <div key={music.previewUrl} className="flex min-h-14 items-center gap-3 py-1">
                    <button
                      type="button"
                      onClick={() => togglePreview(music)}
                      aria-label={
                        previewing === music.previewUrl
                          ? `Pause ${music.title}`
                          : `Preview ${music.title}`
                      }
                      className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[12px] bg-surface-2 text-foreground"
                    >
                      {music.artworkUrl ? (
                        <img
                          src={music.artworkUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <Music2 aria-hidden className="m-auto h-5 w-5" strokeWidth={1.75} />
                      )}
                      <span className="absolute inset-0 grid place-items-center bg-overlay/45 text-media-text">
                        {previewing === music.previewUrl ? (
                          <Pause aria-hidden className="h-4 w-4" />
                        ) : (
                          <Play aria-hidden className="h-4 w-4" />
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => chooseMusic(music)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-[15px] font-semibold">
                        {music.title}
                      </span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {music.artist}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => chooseMusic(music)}
                      aria-label={`Attach ${music.title}`}
                      className={cn(
                        "grid h-11 w-11 shrink-0 place-items-center rounded-full",
                        selected ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {selected ? (
                        <Check aria-hidden className="h-5 w-5" />
                      ) : (
                        <Plus aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </ComposerSheet>

          <ComposerSheet
            open={Boolean(durationPartId)}
            onClose={() => setDurationPartId(null)}
            title="Poll duration"
          >
            <div className="space-y-1 pb-2">
              {DURATIONS.map((option) => (
                <ComposerSheetRow
                  key={option.hours}
                  label={option.label}
                  selected={durationPart?.poll?.hours === option.hours}
                  onClick={() => {
                    if (durationPart?.poll) {
                      updatePart(durationPart.id, {
                        poll: { ...durationPart.poll, hours: option.hours },
                      });
                    }
                    setDurationPartId(null);
                  }}
                />
              ))}
            </div>
          </ComposerSheet>

          {publishing && (
            <div className="absolute inset-0 z-[130] grid place-items-center bg-background/70">
              <div className="flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2.5 text-sm font-semibold">
                <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted-foreground" />
                {progress?.stage === "uploading" ? "Uploading photos…" : "Posting…"}
              </div>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function ComposerIcon({
  label,
  children,
  onClick,
  disabled,
  active,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "grid h-11 w-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-35",
        active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/**
 * A sheet inside the composer.
 *
 * Radix would stack a second modal over the composer, bringing its own shadow
 * and fade. This is just a panel on the composer's own surface: tap the
 * backdrop or the X to close, and the composer keeps its exact state.
 */
function ComposerSheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[120] flex flex-col justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-overlay/70"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "composer-sheet-panel relative flex max-h-[85%] flex-col rounded-t-[24px] border-t border-divider bg-surface pb-[max(env(safe-area-inset-bottom),1rem)]",
          className,
        )}
      >
        <span aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-divider" />
        <div className="flex min-h-11 items-center gap-2 px-4 pt-1">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-[16px] font-bold">
            {title}
          </h2>
          <ComposerIcon label="Close" onClick={onClose}>
            <X aria-hidden className="h-5 w-5" strokeWidth={1.75} />
          </ComposerIcon>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2">
          {children}
        </div>
      </div>
    </div>
  );
}

function ComposerSheetRow({
  label,
  description,
  icon,
  selected,
  danger,
  onClick,
}: {
  label: string;
  description?: string;
  icon?: ReactNode;
  selected?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 rounded-[14px] px-3 py-2 text-left outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary",
        danger ? "text-danger" : "text-foreground",
      )}
    >
      {icon && (
        <span
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2",
            danger ? "text-danger" : selected ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{label}</span>
        {description && (
          <span className="block truncate text-[12px] text-muted-foreground">{description}</span>
        )}
      </span>
      {selected && <Check aria-hidden className="h-5 w-5 shrink-0 text-foreground" />}
    </button>
  );
}

/** The poll, inline: a question, outlined options, a text Add option and the
 *  small duration picker. It keeps the same limits and updates as before. */
function ComposerPoll({
  poll,
  disabled,
  questionId,
  onChange,
  onRemove,
  onChooseDuration,
}: {
  poll: PostDraftPoll;
  disabled: boolean;
  questionId?: string;
  onChange: (poll: PostDraftPoll) => void;
  onRemove: () => void;
  onChooseDuration: () => void;
}) {
  return (
    <div className="mt-3 space-y-2" data-no-post-open>
      <div className="flex items-center gap-2">
        <input
          id={questionId}
          value={poll.question}
          onChange={(event) => onChange({ ...poll, question: event.target.value.slice(0, 200) })}
          placeholder="Ask a question"
          aria-label="Poll question"
          maxLength={200}
          disabled={disabled}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none placeholder:text-muted-foreground disabled:opacity-40"
        />
        <ComposerIcon label="Remove poll" onClick={onRemove} disabled={disabled}>
          <X aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </ComposerIcon>
      </div>

      <div className="space-y-2">
        {poll.options.map((option, index) => (
          <div key={index} className="flex items-center gap-1">
            <input
              value={option}
              onChange={(event) =>
                onChange({
                  ...poll,
                  options: poll.options.map((item, itemIndex) =>
                    itemIndex === index ? event.target.value.slice(0, 80) : item,
                  ),
                })
              }
              placeholder={`Option ${index + 1}`}
              aria-label={`Poll option ${index + 1}`}
              maxLength={80}
              disabled={disabled}
              className="min-h-11 min-w-0 flex-1 rounded-full border border-divider bg-transparent px-4 text-[15px] outline-none placeholder:text-muted-foreground focus:border-divider disabled:opacity-40"
            />
            {poll.options.length > 2 && (
              <ComposerIcon
                label={`Remove option ${index + 1}`}
                disabled={disabled}
                onClick={() =>
                  onChange({
                    ...poll,
                    options: poll.options.filter((_, itemIndex) => itemIndex !== index),
                  })
                }
              >
                <X aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              </ComposerIcon>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-2">
        {poll.options.length < 4 && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...poll, options: [...poll.options, ""] })}
            className="min-h-11 rounded-full px-2 text-[14px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
          >
            Add option
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onChooseDuration}
          className="ml-auto min-h-11 rounded-full px-2 text-[14px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
        >
          Ends in {durationLabel(poll.hours)}
        </button>
      </div>
    </div>
  );
}

/** Only near the limit: a quiet ring that counts what is left. */
function CharacterRing({ progress, remaining }: { progress: number; remaining: number }) {
  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const warning = remaining < 200;

  return (
    <span
      role="img"
      aria-label={`${Math.max(0, remaining)} characters remaining`}
      className="relative grid h-9 w-9 shrink-0 place-items-center"
    >
      <svg viewBox="0 0 36 36" aria-hidden className="h-9 w-9 -rotate-90">
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="text-divider"
        />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, progress)))}
          className={warning ? "text-danger" : "text-foreground"}
        />
      </svg>
      <span
        className={cn(
          "absolute text-[9px] font-semibold tabular-nums",
          warning ? "text-danger" : "text-muted-foreground",
        )}
      >
        {Math.max(0, remaining)}
      </span>
    </span>
  );
}
