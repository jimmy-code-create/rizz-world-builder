import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Send, X, Loader2, BarChart3, Globe, Lock, Plus, ImagePlus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/textarea";
import { createPost, rollbackCreatedPost } from "@/lib/posts";
import { MAX_POST_IMAGES, validatePostImages } from "@/lib/post-quality";
import { createPoll } from "@/lib/polls";
import { QuoteEmbed } from "@/components/post/QuoteEmbed";
import { toast } from "@/lib/toast";
import { useI18n, tf } from "@/lib/i18n";
import { MentionAutocomplete, replaceMention } from "@/components/MentionAutocomplete";
import { confettiBurst } from "@/lib/confetti";
import { GifPicker } from "@/components/GifPicker";
import { ComposerInput, type ComposerInputHandle } from "@/components/chat/ComposerInput";
import { useAvailableEmojis } from "@/lib/emoji-available";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const DRAFT_KEY = "rizz:post-draft";

export function PostComposer({ onPosted }: { onPosted?: () => void } = {}) {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const [caption, setCaption] = useState("");
  useEffect(() => { setCaption(localStorage.getItem(DRAFT_KEY) ?? ""); }, []);
  const [caret, setCaret] = useState(0);
  const [pollOn, setPollOn] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollHours, setPollHours] = useState(24);
  const { t } = useI18n();
  const [visibility, setVisibility] = useState<"public" | "close_friends">("public");
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [images, setImages] = useState<{ file: File; preview: string }[]>([]);
  const previewsRef = useRef<string[]>([]);
  useEffect(() => () => { previewsRef.current.forEach((url) => URL.revokeObjectURL(url)); }, []);
  const fileRef = useRef<HTMLInputElement | null>(null);
  // The caption is a contenteditable field so a custom emoji draws inline; the
  // stored text is still `<:name:id>` (see ComposerInput).
  const textareaRef = useRef<ComposerInputHandle | null>(null);
  const availableEmoji = useAvailableEmojis();
  const emojiUrlById = useMemo(() => {
    const map = new Map<string, string>();
    for (const emoji of availableEmoji.data?.private ?? []) map.set(emoji.id, emoji.url);
    for (const realm of availableEmoji.data?.realms ?? []) {
      for (const emoji of realm.emojis ?? []) map.set(emoji.id, emoji.url);
    }
    return map;
  }, [availableEmoji.data]);
  const postBtnRef = useRef<HTMLButtonElement | null>(null);

  const clearImage = () => {
    previewsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewsRef.current = [];
    setImages([]);
  };
  const pickImages = (files: File[]) => {
    try { validatePostImages([...images.map((image) => image.file), ...files]); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Invalid photos"); return; }
    const added = files.map((file) => ({ file, preview: URL.createObjectURL(file) }));
    previewsRef.current.push(...added.map((image) => image.preview));
    setImages((current) => [...current, ...added]);
  };
  const removeImage = (preview: string) => {
    URL.revokeObjectURL(preview);
    previewsRef.current = previewsRef.current.filter((url) => url !== preview);
    setImages((current) => current.filter((image) => image.preview !== preview));
  };

  // Autosave caption draft to localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (caption) localStorage.setItem(DRAFT_KEY, caption);
    else localStorage.removeItem(DRAFT_KEY);
  }, [caption]);

  // Another surface (a post's "Quote post" action) can preload a quote target.
  useEffect(() => {
    const onQuote = (e: Event) => setQuoteId((e as CustomEvent).detail?.id ?? null);
    window.addEventListener("rizz:quote-post", onQuote as EventListener);
    return () => window.removeEventListener("rizz:quote-post", onQuote as EventListener);
  }, []);

  const mut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
       if (!caption.trim() && !quoteId && !pollOn && !images.length) throw new Error("Write something or add an image before posting");
      if (pollOn && pollOptions.filter((o) => o.trim()).length < 2) {
        throw new Error("A poll needs at least 2 options");
      }
      const row = await createPost({
        authorId: user.id,
        caption,
        visibility,
        quotePostId: quoteId,
        files: images.map((image) => image.file),
      });
      if (pollOn && row?.id && row.moderation_status !== "removed") {
        try {
          await createPoll(row.id, pollQuestion || caption || "Poll", pollOptions, pollHours);
        } catch (error) {
          try {
            await rollbackCreatedPost(row.id, row.media_urls?.length ? row.media_urls : row.media_url);
          } catch (rollbackError) {
            const reason = error instanceof Error ? error.message : "Unknown poll error";
            throw new Error(`${reason}. ${rollbackError instanceof Error ? rollbackError.message : "The post cleanup also failed."}`);
          }
          throw error;
        }
      }
      return row;
    },
    onSuccess: (row) => {
      setCaption("");
      setQuoteId(null);
      setPollOn(false);
      setPollQuestion("");
      setPollOptions(["", ""]);
      setVisibility("public");
      clearImage();
      if (typeof window !== "undefined") localStorage.removeItem(DRAFT_KEY);
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["user-posts"] });
      onPosted?.();
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["dm-threads"] });
      if (row.moderation_status === "removed") { toast.error("Post removed — RIZZ Official sent you the reason."); return; }
      toast.success("Posted to RIZZ ✨");
      const r = postBtnRef.current?.getBoundingClientRect();
      confettiBurst(r ? r.left + r.width / 2 : undefined, r ? r.top : undefined);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const initial = (profile?.display_name || profile?.username || "?").charAt(0).toUpperCase();

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass mb-6 rounded-3xl border border-divider p-4 transition-colors focus-within:border-divider md:p-5"
    >
      <div className="flex gap-3">
        <UserAvatar src={profile?.avatar_url} fallback={initial} size="md" className="shrink-0" />
        <div className="flex-1 min-w-0 relative">
          <ComposerInput
            ref={textareaRef}
            value={caption}
            onChange={(next, nextCaret) => {
              setCaption(next);
              setCaret(nextCaret);
            }}
            onKeyUp={() => setCaret(textareaRef.current?.getCaret() ?? 0)}
            onClick={() => setCaret(textareaRef.current?.getCaret() ?? 0)}
            resolveEmoji={(parts) => emojiUrlById.get(parts.id) ?? null}
            ariaLabel={t("drop_placeholder")}
            placeholder={t("drop_placeholder")}
            className="min-h-[60px] border-0 px-0 text-base placeholder:text-muted-foreground/60 focus-visible:ring-0"
          />
          <MentionAutocomplete
            value={caption}
            caret={caret}
            onPick={(username) => {
              const { value, caret: nc } = replaceMention(caption, caret, username);
              setCaption(value);
              setCaret(nc);
              requestAnimationFrame(() => {
                const ta = textareaRef.current;
                if (ta) { ta.focus(); ta.setSelection(nc); }
              });
            }}
          />
          {quoteId && (
            <div className="relative mt-2">
              <QuoteEmbed postId={quoteId} />
              <button
                type="button"
                onClick={() => setQuoteId(null)}
                className="absolute right-6 top-2 grid h-7 w-7 place-items-center rounded-full glass-strong hover:bg-destructive/20"
                aria-label="Remove quote"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {images.length > 0 && (
            <div className="mt-3">
              <div className="flex gap-2 overflow-x-auto pb-2">
                {images.map((image, index) => <div key={image.preview} className="relative h-28 w-24 shrink-0">
                  <img src={image.preview} alt={`Photo ${index + 1}`} className="h-full w-full rounded-md object-cover" />
                  <Button type="button" size="icon" variant="secondary" className="absolute right-1 top-1 h-6 w-6" aria-label={`Remove photo ${index + 1}`} disabled={mut.isPending} onClick={() => removeImage(image.preview)}><X className="h-3 w-3" /></Button>
                </div>)}
              </div>
              <span className="text-xs text-muted-foreground">{images.length}/{MAX_POST_IMAGES}</span>
            </div>
          )}

          {pollOn && (
            <div className="mt-3 space-y-2 rounded-2xl border border-divider bg-foreground/[0.03] p-3">
              <input
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value.slice(0, 200))}
                placeholder={t("poll_question_ph")}
                className="w-full rounded-lg bg-transparent px-2 py-1.5 text-sm font-semibold outline-none placeholder:text-muted-foreground/60"
              />
              {pollOptions.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    value={o}
                    onChange={(e) => setPollOptions((p) => p.map((v, j) => (j === i ? e.target.value.slice(0, 80) : v)))}
                    placeholder={tf("poll_option", { n: i + 1 })}
                    className="flex-1 min-w-0 rounded-lg border border-divider bg-transparent px-2.5 py-1.5 text-sm outline-none focus:border-divider"
                  />
                  {pollOptions.length > 2 && (
                    <button type="button" onClick={() => setPollOptions((p) => p.filter((_, j) => j !== i))}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-foreground/10" aria-label={t("remove_option")}>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                {pollOptions.length < 4 && (
                  <button type="button" onClick={() => setPollOptions((p) => [...p, ""])}
                    className="inline-flex items-center gap-1 rounded-full border border-divider px-2.5 py-1 text-xs hover:bg-foreground/5">
                    <Plus className="h-3 w-3" /> {t("add_option")}
                  </button>
                )}
                <select
                  value={pollHours}
                  onChange={(e) => setPollHours(Number(e.target.value))}
                  className="rounded-full border border-divider bg-transparent px-2.5 py-1 text-xs outline-none"
                >
                  <option value={6}>{t("poll_6h")}</option>
                  <option value={24}>{t("poll_1d")}</option>
                  <option value={72}>{t("poll_3d")}</option>
                  <option value={168}>{t("poll_1w")}</option>
                </select>
                <button type="button" onClick={() => setPollOn(false)}
                  className="ml-auto text-xs text-muted-foreground hover:text-foreground">{t("remove_poll")}</button>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-divider">
            <div className="flex items-center gap-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                aria-label="Attach an image"
                onChange={(e) => {
                  pickImages(Array.from(e.target.files ?? []));
                  e.currentTarget.value = "";
                }}
              />
              <Button
                variant="ghost"
                size="icon"
                type="button"
                disabled={mut.isPending || images.length >= MAX_POST_IMAGES}
                onClick={() => fileRef.current?.click()}
                className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-foreground/5 ${images.length ? "text-primary bg-foreground/5" : "text-primary"}`}
                aria-label="Attach an image"
                aria-pressed={!!images.length}
              >
                <ImagePlus className="h-5 w-5" />
              </Button>
              <GifPicker
                onSelect={(marker) => {
                  const parsed = /^<(a?):([A-Za-z0-9_]+):([0-9a-fA-F-]{36})>$/.exec(marker);
                  if (parsed) {
                    // A custom emoji lands at the caret and shows immediately.
                    textareaRef.current?.insertEmoji(marker, {
                      animated: parsed[1] === "a",
                      name: parsed[2],
                      id: parsed[3],
                      token: marker,
                    });
                    setCaption(textareaRef.current?.getValue() ?? caption);
                    return;
                  }
                  setCaption((current) => `${current}${current ? " " : ""}${marker}`);
                }}
              />
              <button
                type="button"
                onClick={() => setPollOn((p) => !p)}
                className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-foreground/5 ${pollOn ? "text-primary bg-foreground/5" : "text-primary"}`}
                aria-label={t("add_poll")}
              >
                <BarChart3 className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setVisibility((v) => (v === "public" ? "close_friends" : "public"))}
                className={`flex h-9 items-center gap-1 rounded-full px-2 text-[11px] font-medium hover:bg-foreground/5 ${
                  visibility === "close_friends" ? "text-success" : "text-muted-foreground"
                }`}
                aria-label={t("audience_toggle")}
              >
                {visibility === "close_friends" ? <Lock className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                <span className="hidden sm:inline">{visibility === "close_friends" ? t("audience_close") : t("audience_everyone")}</span>
              </button>
            </div>
            <Button
              ref={postBtnRef}
              size="sm"
              onClick={() => mut.mutate()}
               disabled={mut.isPending || (!caption.trim() && !quoteId && !pollOn && !images.length)}
              className="bg-primary text-primary-foreground border-0 shadow-md hover:opacity-90 px-5"
            >
              {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="h-4 w-4 mr-1" /> {t("post")}</>}
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}