import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Check,
  ChevronDown,
  Globe,
  ImagePlay,
  ImagePlus,
  ListPlus,
  Loader2,
  Lock,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Smile,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ComposerInput, type ComposerInputHandle } from "@/components/chat/ComposerInput";
import { GifPicker } from "@/components/GifPicker";
import { MentionAutocomplete, replaceMention } from "@/components/MentionAutocomplete";
import { QuoteEmbed } from "@/components/post/QuoteEmbed";
import { PostMusicPill } from "@/components/post/PostMusicPill";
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
import type { ComposerIntent } from "@/lib/composer";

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
  onPosted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId?: string | null;
  intent?: ComposerIntent;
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
  const threadCount = parts.filter(partHasContent).length;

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
      setProgress(null);
      setSavedAt(null);
      onOpenChange(false);
      onPosted?.();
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

  function closeComposer() {
    if (publishing) return;
    persistNow();
    // Photos stay attached in memory so stepping out of the composer and back
    // in doesn't quietly drop them; only publishing or the unmount cleanup
    // releases their object URLs.
    setMusicOpen(false);
    setGifOpen(false);
    setProgress(null);
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }
    closeComposer();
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

  // Escape closes the song panel first; only an Escape with no panel open
  // reaches the dialog and saves the draft.
  useEffect(() => {
    if (!musicOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMusicOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [musicOpen]);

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

  function addThreadPart() {
    if (publishing || parts.length >= MAX_THREAD_PARTS) return;
    const next = blankPart();
    setParts((current) => [...current, next]);
    window.setTimeout(() => {
      inputRefs.current.get(next.id)?.focus();
      inputRefs.current.get(next.id)?.element()?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    }, 60);
  }

  function removeThreadPart(id: string) {
    if (publishing || parts.length <= 1) return;
    const part = parts.find((item) => item.id === id);
    for (const image of part?.images ?? []) {
      URL.revokeObjectURL(image.preview);
      previewUrls.current.delete(image.preview);
    }
    setParts((current) => current.filter((item) => item.id !== id));
    if (activePartId === id) setActivePartId(parts[0]?.id ?? null);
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

  function removeMusic() {
    if (!activePart) return;
    updatePart(activePart.id, { music: null });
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
    setMusicPartId(activePart.id);
    setMusicOpen((current) => !current);
  }

  function openPicker(tab: "emoji" | "gifs") {
    setGifTab(tab);
    setGifOpen(true);
  }

  const progressPercent = progress
    ? Math.min(
        100,
        Math.round(
          ((progress.partIndex + (progress.stage === "saving" ? 1 : 0.45)) / progress.total) * 100,
        ),
      )
    : 0;

  const statusLine =
    publishing && progress
      ? `${progress.stage === "uploading" ? "Uploading" : "Posting"} ${progress.partIndex + 1} of ${progress.total}…`
      : visibility === "close_friends"
        ? "Close friends only"
        : "Everyone can see this";

  const initial = (profile?.display_name || profile?.username || "?").charAt(0).toUpperCase();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-overlay/70 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <DialogPrimitive.Content
          aria-busy={publishing}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              if (!publishing && hasContent) publish.mutate();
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
          className="fixed inset-0 z-[100] flex h-[100dvh] w-full flex-col overflow-hidden bg-background text-foreground outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-3 data-[state=closed]:slide-out-to-bottom-3 motion-reduce:animate-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(92dvh,880px)] sm:w-[min(94vw,720px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[24px] sm:border sm:border-divider sm:shadow-2xl"
        >
          <DialogPrimitive.Title className="sr-only">New post</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Write a post, add photos, a song or a poll, or start a thread.
          </DialogPrimitive.Description>

          <header className="relative flex shrink-0 items-center justify-between gap-3 border-b border-divider/70 px-3 pb-2 pt-[max(env(safe-area-inset-top),0.5rem)] sm:px-4 sm:py-3">
            <CloseButton
              onClick={closeComposer}
              disabled={publishing}
              aria-label="Close composer and save draft"
              className="text-foreground/80"
            />
            <div className="pointer-events-none absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2 text-center">
              <p className="font-display text-[15px] font-semibold leading-tight">New drop</p>
              <p className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {statusLine}
              </p>
            </div>
            <Button
              ref={postButtonRef}
              type="button"
              size="sm"
              onClick={() => publish.mutate()}
              disabled={publishing || !hasContent}
              title="Post (Ctrl/⌘ + Enter)"
              className="h-9 min-w-[76px] rounded-full border-0 bg-primary px-4 text-[13px] font-bold text-primary-foreground hover:opacity-90 disabled:opacity-40"
            >
              {publishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : threadCount > 1 ? (
                "Post all"
              ) : (
                t("post")
              )}
            </Button>
            {publishing && (
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-px bg-primary transition-[width] duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            )}
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            <div className="mx-auto w-full max-w-[620px] px-4 pb-8 pt-4 sm:px-6">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={profile?.avatar_url}
                  fallback={initial}
                  size="md"
                  className="shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-tight">
                    {profile?.display_name || profile?.username || "You"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    @{profile?.username || "you"}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      disabled={publishing}
                      aria-label={t("audience_toggle")}
                      className={cn(
                        "flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors",
                        visibility === "close_friends"
                          ? "border-success/35 bg-success/10 text-success"
                          : "border-divider bg-surface-2 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {visibility === "close_friends" ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Globe className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {visibility === "close_friends"
                          ? t("audience_close")
                          : t("audience_everyone")}
                      </span>
                      <ChevronDown className="h-3 w-3 opacity-60" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-60 rounded-xl border-divider bg-card p-1.5"
                  >
                    <DropdownMenuItem
                      onSelect={() => setVisibility("public")}
                      className="gap-2.5 rounded-lg px-2.5 py-2"
                    >
                      <Globe className="h-4 w-4 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">
                          {t("audience_everyone")}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          Anyone on RIZZ can see this drop.
                        </span>
                      </span>
                      {visibility === "public" && <Check className="h-4 w-4 text-primary" />}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setVisibility("close_friends")}
                      className="gap-2.5 rounded-lg px-2.5 py-2"
                    >
                      <Lock className="h-4 w-4 text-success" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{t("audience_close")}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          Only your close friends list.
                        </span>
                      </span>
                      {visibility === "close_friends" && <Check className="h-4 w-4 text-success" />}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="mt-3">
                {parts.map((part, index) => {
                  const active = activePart?.id === part.id;
                  const remaining = 2000 - part.caption.length;
                  return (
                    <div key={part.id} className="relative flex gap-3">
                      <div className="flex w-6 shrink-0 flex-col items-center pt-1">
                        <span
                          className={cn(
                            "grid h-6 w-6 place-items-center rounded-full border text-[10px] font-bold transition-colors",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-divider bg-surface-2 text-muted-foreground",
                          )}
                          aria-hidden
                        >
                          {index + 1}
                        </span>
                        {index < parts.length - 1 && (
                          <span
                            className="mt-1 w-px flex-1 bg-gradient-to-b from-divider to-divider/30"
                            aria-hidden
                          />
                        )}
                      </div>

                      <div
                        className={cn(
                          "mb-2 min-w-0 flex-1 rounded-2xl border p-2.5 transition-colors sm:p-3",
                          active
                            ? "border-divider bg-surface-2/55"
                            : "border-divider/50 bg-transparent",
                        )}
                      >
                        <div className="relative">
                          <ComposerInput
                            ref={(handle) => {
                              if (handle) inputRefs.current.set(part.id, handle);
                              else inputRefs.current.delete(part.id);
                            }}
                            value={part.caption}
                            onChange={(next, caret) => {
                              setActivePartId(part.id);
                              setCaretByPart((current) => ({ ...current, [part.id]: caret }));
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
                            ariaLabel={index === 0 ? "Post text" : `Thread post ${index + 1} text`}
                            placeholder={
                              index === 0
                                ? t("drop_placeholder")
                                : `Continue the thread… (${index + 1})`
                            }
                            className={cn(
                              "whitespace-pre-wrap break-words border-0 bg-transparent px-1 py-1 leading-relaxed outline-none ring-0 focus-visible:ring-0",
                              index === 0 ? "min-h-[70px] text-[17px]" : "min-h-[54px] text-[16px]",
                              "placeholder:text-muted-foreground/55",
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

                        <div className="flex items-center justify-between gap-2 px-1">
                          <div className="flex items-center gap-2">
                            {part.poll && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                <BarChart3 className="h-3 w-3" /> Poll
                              </span>
                            )}
                            {part.music && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                <Music2 className="h-3 w-3" /> Song
                              </span>
                            )}
                            {part.images.length > 0 && (
                              <span className="text-[10px] font-medium text-muted-foreground">
                                {part.images.length}/{MAX_POST_IMAGES} photos
                              </span>
                            )}
                          </div>
                          <span
                            className={cn(
                              "text-[10px] tabular-nums",
                              remaining < 0
                                ? "font-semibold text-danger"
                                : remaining < 200
                                  ? "font-medium text-warning"
                                  : "text-muted-foreground/60",
                            )}
                            aria-live="polite"
                          >
                            {part.caption.length > 1600 ? `${part.caption.length}/2000` : ""}
                          </span>
                        </div>

                        {part.images.length > 0 && (
                          <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                            {part.images.map((image, imageIndex) => (
                              <div
                                key={image.id}
                                className="group relative aspect-square overflow-hidden rounded-xl bg-surface-3"
                              >
                                <img
                                  src={image.preview}
                                  alt={`Attachment ${imageIndex + 1}`}
                                  className="h-full w-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeImage(part.id, image)}
                                  disabled={publishing}
                                  aria-label={`Remove photo ${imageIndex + 1}`}
                                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-overlay/70 text-white backdrop-blur-sm transition hover:bg-danger"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                            {part.images.length < MAX_POST_IMAGES && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActivePartId(part.id);
                                  fileRef.current?.click();
                                }}
                                disabled={publishing}
                                className="grid aspect-square place-items-center rounded-xl border border-dashed border-divider bg-surface-2/40 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                                aria-label="Add more photos"
                              >
                                <Plus className="h-5 w-5" />
                              </button>
                            )}
                          </div>
                        )}

                        {part.poll && (
                          <div className="mt-2.5 rounded-xl border border-divider bg-background/55 p-2.5">
                            <div className="flex items-center justify-between gap-2 px-1 pb-1">
                              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                                Poll
                              </span>
                              <button
                                type="button"
                                onClick={() => updatePart(part.id, { poll: null })}
                                disabled={publishing}
                                className="text-[10px] font-semibold text-muted-foreground hover:text-danger"
                              >
                                {t("remove_poll")}
                              </button>
                            </div>
                            <input
                              id={index === 0 ? "composer-poll-question" : undefined}
                              value={part.poll.question}
                              onChange={(event) =>
                                updatePart(part.id, {
                                  poll: {
                                    ...part.poll!,
                                    question: event.target.value.slice(0, 200),
                                  },
                                })
                              }
                              placeholder={t("poll_question_ph")}
                              maxLength={200}
                              className="w-full rounded-lg bg-transparent px-1.5 py-1.5 text-sm font-semibold outline-none placeholder:text-muted-foreground/55"
                            />
                            <div className="space-y-1.5">
                              {part.poll.options.map((option, optionIndex) => (
                                <div key={optionIndex} className="flex items-center gap-1.5">
                                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-divider text-[9px] font-semibold text-muted-foreground">
                                    {optionIndex + 1}
                                  </span>
                                  <input
                                    value={option}
                                    onChange={(event) =>
                                      updatePart(part.id, {
                                        poll: {
                                          ...part.poll!,
                                          options: part.poll!.options.map((item, itemIndex) =>
                                            itemIndex === optionIndex
                                              ? event.target.value.slice(0, 80)
                                              : item,
                                          ),
                                        },
                                      })
                                    }
                                    placeholder={tf("poll_option", { n: optionIndex + 1 })}
                                    maxLength={80}
                                    className="min-w-0 flex-1 rounded-lg border border-divider bg-background/40 px-2.5 py-1.5 text-sm outline-none focus:border-primary/50"
                                  />
                                  {part.poll!.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updatePart(part.id, {
                                          poll: {
                                            ...part.poll!,
                                            options: part.poll!.options.filter(
                                              (_, itemIndex) => itemIndex !== optionIndex,
                                            ),
                                          },
                                        })
                                      }
                                      aria-label={t("remove_option")}
                                      className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 px-0.5">
                              {part.poll.options.length < 4 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updatePart(part.id, {
                                      poll: {
                                        ...part.poll!,
                                        options: [...part.poll!.options, ""],
                                      },
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-divider px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                                >
                                  <Plus className="h-3 w-3" /> {t("add_option")}
                                </button>
                              )}
                              <span className="ml-auto flex items-center gap-1">
                                {DURATIONS.map((option) => (
                                  <button
                                    key={option.hours}
                                    type="button"
                                    onClick={() =>
                                      updatePart(part.id, {
                                        poll: { ...part.poll!, hours: option.hours },
                                      })
                                    }
                                    aria-pressed={part.poll!.hours === option.hours}
                                    className={cn(
                                      "rounded-full px-2 py-1 text-[10px] font-semibold transition-colors",
                                      part.poll!.hours === option.hours
                                        ? "bg-primary text-primary-foreground"
                                        : "text-muted-foreground hover:bg-foreground/5",
                                    )}
                                  >
                                    {option.label}
                                  </button>
                                ))}
                              </span>
                            </div>
                          </div>
                        )}

                        {part.music && (
                          <div className="mt-2.5">
                            <PostMusicPill
                              music={part.music}
                              onRemove={
                                publishing ? undefined : () => updatePart(part.id, { music: null })
                              }
                            />
                          </div>
                        )}

                        {index === 0 && quoteId && (
                          <div className="relative mt-2.5">
                            <QuoteEmbed postId={quoteId} />
                            <button
                              type="button"
                              onClick={() => setQuoteId(null)}
                              disabled={publishing}
                              aria-label="Remove quoted post"
                              className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-overlay/60 text-white backdrop-blur-sm hover:bg-danger"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        {parts.length > 1 && (
                          <div className="mt-2 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeThreadPart(part.id)}
                              disabled={publishing}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger"
                            >
                              <Trash2 className="h-3 w-3" /> Remove post
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {parts.length < MAX_THREAD_PARTS && (
                  <div className="mt-1 flex gap-3">
                    <div className="flex w-6 shrink-0 justify-center pt-1">
                      <span className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-divider text-muted-foreground">
                        <Plus className="h-3 w-3" />
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={addThreadPart}
                      disabled={publishing}
                      className="flex min-h-11 flex-1 items-center gap-2 rounded-2xl border border-dashed border-divider px-3 text-left text-[13px] font-semibold text-muted-foreground transition-colors hover:border-primary/35 hover:bg-primary/[0.04] hover:text-primary"
                    >
                      <ListPlus className="h-4 w-4" />
                      Add to thread
                      <span className="ml-auto text-[10px] font-medium text-muted-foreground/70">
                        {parts.length}/{MAX_THREAD_PARTS}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <p className="mt-4 px-1 text-[10px] leading-relaxed text-muted-foreground/70">
                Drafts save on this device.{" "}
                <kbd className="rounded border border-divider px-1 py-px font-sans">⌘/Ctrl</kbd>
                {" + "}
                <kbd className="rounded border border-divider px-1 py-px font-sans">↵</kbd> posts.
              </p>
            </div>
          </div>

          <footer className="relative shrink-0 border-t border-divider/70 bg-background px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1.5 sm:px-4">
            <TooltipProvider delayDuration={350}>
              <div className="mx-auto flex w-full max-w-[620px] items-center gap-0.5 sm:gap-1">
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
                <ToolbarButton
                  label="Photos"
                  disabled={publishing || (activePart?.images.length ?? 0) >= MAX_POST_IMAGES}
                  onClick={() => {
                    if (activePart) setActivePartId(activePart.id);
                    fileRef.current?.click();
                  }}
                >
                  <ImagePlus className="h-[19px] w-[19px]" />
                </ToolbarButton>
                <ToolbarButton
                  label="GIFs"
                  disabled={publishing}
                  onClick={() => openPicker("gifs")}
                >
                  <ImagePlay className="h-[19px] w-[19px]" />
                </ToolbarButton>
                <ToolbarButton
                  label="Emoji"
                  disabled={publishing}
                  onClick={() => openPicker("emoji")}
                >
                  <Smile className="h-[19px] w-[19px]" />
                </ToolbarButton>
                <ToolbarButton
                  label={activePart?.music ? "Change song" : "Music"}
                  disabled={publishing}
                  onClick={toggleMusicPanel}
                  active={musicOpen || Boolean(activePart?.music)}
                >
                  <Music2 className="h-[19px] w-[19px]" />
                </ToolbarButton>
                <ToolbarButton
                  label={t("add_poll")}
                  disabled={publishing}
                  onClick={() => activePart && togglePoll(activePart)}
                  active={Boolean(activePart?.poll)}
                >
                  <BarChart3 className="h-[19px] w-[19px]" />
                </ToolbarButton>

                <span className="ml-auto flex items-center gap-1 pr-1 text-[10px] font-medium text-muted-foreground">
                  {publishing ? (
                    <Loader2 className="h-3 w-3 animate-spin text-primary" />
                  ) : savedAt ? (
                    <>
                      <Check className="h-3 w-3 text-success" /> Draft saved
                    </>
                  ) : (
                    <>{threadCount > 1 ? `${threadCount} posts` : ""}</>
                  )}
                </span>
              </div>
            </TooltipProvider>
          </footer>

          <GifPicker
            key={gifTab}
            hideTrigger
            initialTab={gifTab}
            open={gifOpen}
            onOpenChange={setGifOpen}
            onSelect={insertPickerMarker}
          />

          <AnimatePresence>
            {musicOpen && (
              <motion.div
                key="music-panel"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-[120] flex flex-col justify-end"
                role="dialog"
                aria-modal="true"
                aria-label="Add music"
              >
                <button
                  type="button"
                  aria-label="Close music picker"
                  onClick={() => setMusicOpen(false)}
                  className="absolute inset-0 bg-overlay/65 backdrop-blur-[1px]"
                />
                <motion.div
                  initial={{ y: 36, opacity: 0.7 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 24, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  className="relative flex max-h-[68%] flex-col rounded-t-[24px] border-t border-divider bg-card shadow-[0_-12px_40px_rgba(0,0,0,0.35)]"
                >
                  <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-3">
                    <div>
                      <p className="font-display text-lg font-semibold leading-tight">Add music</p>
                      <p className="text-[11px] text-muted-foreground">
                        A 30-second preview plays right on the post.
                      </p>
                    </div>
                    <CloseButton
                      onClick={() => setMusicOpen(false)}
                      aria-label="Close music picker"
                    />
                  </div>
                  <label className="mx-4 mb-3 mt-2 flex items-center gap-2 rounded-full border border-divider bg-surface-2 px-3.5 py-2.5">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <input
                      autoFocus
                      value={musicTerm}
                      onChange={(event) => setMusicTerm(event.target.value)}
                      placeholder="Search songs or artists"
                      aria-label="Search songs or artists"
                      className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                    />
                    {musicLoading && (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    )}
                  </label>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(env(safe-area-inset-bottom),1rem)]">
                    {musicError && <p className="p-4 text-sm text-destructive">{musicError}</p>}
                    {!musicError && !musicLoading && musicResults.length === 0 && (
                      <p className="p-4 text-sm text-muted-foreground">No songs found.</p>
                    )}
                    {musicResults.map((music) => {
                      const selected = (activePart?.music?.previewUrl ?? "") === music.previewUrl;
                      return (
                        <div
                          key={music.previewUrl}
                          className={cn(
                            "flex items-center gap-2.5 rounded-2xl p-2 transition-colors hover:bg-foreground/[0.05]",
                            selected && "bg-primary/[0.06]",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => togglePreview(music)}
                            aria-label={
                              previewing === music.previewUrl
                                ? `Pause ${music.title}`
                                : `Preview ${music.title}`
                            }
                            className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-surface-2"
                          >
                            {music.artworkUrl ? (
                              <img
                                src={music.artworkUrl}
                                alt=""
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <Music2 className="m-auto h-5 w-5 text-primary" />
                            )}
                            <span className="absolute inset-0 grid place-items-center bg-overlay/35">
                              {previewing === music.previewUrl ? (
                                <Pause className="h-4 w-4 text-white" />
                              ) : (
                                <Play className="h-4 w-4 text-white" />
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => chooseMusic(music)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="block truncate text-sm font-semibold">
                              {music.title}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {music.artist}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => chooseMusic(music)}
                            aria-label={`Attach ${music.title}`}
                            className={cn(
                              "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors",
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "bg-surface-2 text-muted-foreground hover:bg-primary hover:text-primary-foreground",
                            )}
                          >
                            {selected ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {publishing && (
            <div className="absolute inset-0 z-[130] grid place-items-center bg-background/55 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-full border border-divider bg-card px-4 py-2.5 text-sm font-semibold shadow-lg">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                {progress?.stage === "uploading" ? "Uploading photos…" : "Posting…"}
              </div>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function ToolbarButton({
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
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          aria-pressed={active}
          className={cn(
            "relative grid h-10 w-10 place-items-center rounded-full transition-colors disabled:opacity-35",
            active
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
          )}
        >
          {children}
          {active && (
            <span
              aria-hidden
              className="absolute right-1.5 top-1.5 h-1 w-1 rounded-full bg-primary"
            />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}
