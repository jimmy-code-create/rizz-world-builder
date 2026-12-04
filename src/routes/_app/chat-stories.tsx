import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { motion } from "framer-motion";
import {
  Heart,
  Loader2,
  MessageSquareText,
  Play,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { toast } from "@/lib/toast";
import {
  ChatStoryPlayer,
  type ChatStory,
  type StoryLine,
  type StoryChoice,
} from "@/components/chatstory/ChatStoryPlayer";
import { ROOM_4B_HOOK, ROOM_4B_TITLE } from "@/components/chatstory/room4b-story";
import { generateChatStory, saveGeneratedStoryToSupabase } from "@/lib/story-generation";
import { STORY_LENGTH_PLANS, type StoryLength } from "@/lib/story-length";
import { parseStoryUpload, TEMPLATE_NOTICES, describeUploadError } from "@/lib/chat-story-import";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_app/chat-stories")({
  head: () => ({
    meta: [
      { title: "Chat Stories · RIZZ" },
      {
        name: "description",
        content:
          "Bite-size funny, chaotic and spooky stories told as text conversations. Tap through them like you're reading someone's chat.",
      },
      { property: "og:title", content: "Chat Stories · RIZZ" },
      {
        property: "og:description",
        content:
          "Tap-to-read chat stories: wrong numbers, haunted fridges and gym crush disasters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Chat Stories · RIZZ" },
      { name: "twitter:description", content: "Tap-to-read chat stories on RIZZ." },
    ],
  }),
  component: ChatStoriesPage,
});

const CATEGORIES = ["all", "funny", "chaos", "horror", "cringe"] as const;
const QUICK_PROMPTS = [
  "Late-night elevator at 2:13 AM",
  "Confessing feelings to my best friend",
  "A wrong number texting from my own contact",
  "Gym crush disaster",
] as const;
type StoryCategory = "horror" | "funny" | "chaos" | "cringe";
type ListedChatStory = ChatStory & { likes_count: number; created_by: string | null };
const GENRES: StoryCategory[] = ["horror", "funny", "chaos", "cringe"];

function ChatStoriesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [isGenOpen, setIsGenOpen] = useState(false);
  const [genPrompt, setGenPrompt] = useState("");
  const [genCategory, setGenCategory] = useState<StoryCategory>("horror");
  const [genLang, setGenLang] = useState<"hi" | "en">("en");
  const [genLength, setGenLength] = useState<StoryLength>("short");
  const [genProgress, setGenProgress] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedStoryId, setGeneratedStoryId] = useState<string | null>(null);
  const [generatedLanguage, setGeneratedLanguage] = useState<"hi" | "en">("en");
  const [storyToDelete, setStoryToDelete] = useState<ListedChatStory | null>(null);
  const [isDeletingStory, setIsDeletingStory] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Rizz voice command "ek story bana do" opens the generator dialog.
  useEffect(() => {
    const onOpenGenerator = () => setIsGenOpen(true);
    window.addEventListener("rizz:create-story", onOpenGenerator);
    return () => window.removeEventListener("rizz:create-story", onOpenGenerator);
  }, []);

  const stories = useQuery({
    queryKey: ["chat-stories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("chat_stories").select("*").order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as ListedChatStory[];
    },
  });

  const likes = useQuery({
    queryKey: ["chat-story-likes", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("chat_story_likes")
        .select("story_id")
        .eq("user_id", user!.id);
      return new Set((data ?? []).map((r: { story_id: string }) => r.story_id));
    },
    enabled: !!user,
  });

  const lines = useQuery({
    queryKey: ["chat-story-lines", openId],
    queryFn: async () => {
      // Supabase caps a single response (1,000 rows by default), so long
      // stories are fetched page by page until every message is loaded.
      const PAGE_SIZE = 1000;
      const rows: StoryLine[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
          .from("chat_story_lines")
          .select("idx,speaker,body,body_en,next_idx,chapter")
          .eq("story_id", openId!)
          .order("idx")
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        const page = (data ?? []) as unknown as StoryLine[];
        rows.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
      return rows;
    },
    enabled: !!openId,
  });

  const choices = useQuery({
    queryKey: ["chat-story-choices", openId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_story_choices")
        .select("at_idx,position,label,label_en,reply_body,reply_body_en,goto_idx")
        .eq("story_id", openId!)
        .order("position");
      if (error) throw error;
      return (data ?? []) as unknown as StoryChoice[];
    },
    enabled: !!openId,
  });

  const toggleLike = async (storyId: string) => {
    if (!user) return toast.info("Sign in to like stories");
    const isLiked = likes.data?.has(storyId);
    if (isLiked)
      await supabase
        .from("chat_story_likes")
        .delete()
        .eq("story_id", storyId)
        .eq("user_id", user.id);
    else await supabase.from("chat_story_likes").insert({ story_id: storyId, user_id: user.id });
    qc.invalidateQueries({ queryKey: ["chat-story-likes", user.id] });
  };

  const deleteStory = async () => {
    const story = storyToDelete;
    if (!story || !user || isDeletingStory) return;
    setIsDeletingStory(true);
    try {
      const { data, error } = await supabase
        .from("chat_stories")
        .delete()
        .eq("id", story.id)
        .eq("created_by", user.id)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This story could not be deleted or is no longer available.");

      await qc.invalidateQueries({ queryKey: ["chat-stories"] });
      if (openId === story.id) setOpenId(null);
      if (generatedStoryId === story.id) setGeneratedStoryId(null);
      setStoryToDelete(null);
      toast.success("Story deleted.");
    } catch (error) {
      console.error("Delete story failed:", error);
      toast.error(
        error instanceof Error ? error.message : "Couldn't delete this story. Please try again.",
      );
    } finally {
      setIsDeletingStory(false);
    }
  };

  /**
   * Deletes every story this user created (other authors' stories are never
   * touched; the database policies enforce that too). Used when starting
   * fresh with newly generated sagas.
   */
  const deleteAllMyStories = async () => {
    if (!user || isDeletingAll) return;
    const mine = (stories.data ?? []).filter((s) => s.created_by === user.id);
    if (mine.length === 0) {
      setIsDeleteAllOpen(false);
      return;
    }
    setIsDeletingAll(true);
    try {
      let deleted = 0;
      for (const story of mine) {
        const { error } = await supabase
          .from("chat_stories")
          .delete()
          .eq("id", story.id)
          .eq("created_by", user.id);
        if (error) throw error;
        deleted += 1;
      }
      await qc.invalidateQueries({ queryKey: ["chat-stories"] });
      setOpenId(null);
      setGeneratedStoryId(null);
      setIsDeleteAllOpen(false);
      toast.success(`Deleted ${deleted} ${deleted === 1 ? "story" : "stories"}.`);
    } catch (error) {
      console.error("Delete all stories failed:", error);
      toast.error(
        error instanceof Error ? error.message : "Couldn't delete those stories. Please try again.",
      );
    } finally {
      setIsDeletingAll(false);
    }
  };

  const generateStory = async () => {
    if (isGenerating) return;
    if (!user) {
      toast.info("Sign in to create a story");
      return;
    }
    const prompt = genPrompt.trim();
    if (prompt.length < 4) {
      toast.error("Add a prompt with at least 4 characters.");
      return;
    }

    setIsGenerating(true);
    setGenProgress(null);
    try {
      const result = await generateChatStory(
        {
          prompt,
          category: genCategory,
          language: genLang,
          length: genLength,
        },
        (progress) => {
          setGenProgress(`Writing chapter ${progress.chapter} of ${progress.totalChapters}…`);
        },
      );
      const generatedStory = result.story;
      const storyId = await saveGeneratedStoryToSupabase(generatedStory);
      await qc.invalidateQueries({ queryKey: ["chat-stories"] });
      setGeneratedStoryId(storyId);
      setGeneratedLanguage(genLang);
      setGenPrompt("");
      setGenCategory("horror");
      setGenLang("en");
      setGenLength("short");
      setIsGenOpen(false);
      if (result.source === "template") {
        toast.warning("Built-in story used", {
          description: TEMPLATE_NOTICES[result.reason === "ok" ? "request_failed" : result.reason],
          duration: 8000,
        });
      } else {
        toast.success("Your story is ready.");
      }
      setOpenId(storyId);
    } catch (error: unknown) {
      console.error("Create story failed:", error);
      const msg = error instanceof Error ? error.message : "";
      let friendly = "Couldn't create your story right now. Please try again in a moment.";
      if (/sign in/i.test(msg)) friendly = msg;
      else if (/STORY_EMPTY/.test(msg))
        friendly = "The story writer didn't answer. Please try again.";
      else if (/row-level security|permission denied|created_by/i.test(msg))
        friendly = "Couldn't save your story. Please try again later.";
      toast.error(friendly);
    } finally {
      setIsGenerating(false);
      setGenProgress(null);
    }
  };

  /**
   * Story upload: JSON author files and flat exports use the documented
   * schema (with `emotion`/`delay_ms` mapped to voice effects), and plain
   * `.txt` / `.md` scripts are read as chats. Long scripts are saved in
   * batches, so books of 1,000+ messages import fine. The story is inserted
   * through this user's own session, so the existing RLS policies decide what
   * is allowed.
   */
  const importStoryFile = async (file: File) => {
    if (isImporting) return;
    if (!user) {
      toast.info("Sign in to upload stories");
      return;
    }
    // 5 MB keeps huge sagas saveable while rejecting accidental binaries early.
    if (file.size > 5_000_000) {
      setImportError("That file is too large (over ~5 MB). Split it and upload each part.");
      return;
    }
    setIsImporting(true);
    setImportError(null);
    setImportStatus("Reading the story…");
    try {
      const contents = await file.text();
      if (!contents.trim()) {
        throw new Error("That file is empty.");
      }
      const story = parseStoryUpload(contents);
      if (story.lines.length === 0) {
        throw new Error("No story messages found in that file.");
      }
      setImportStatus(`Saving ${story.lines.length} messages…`);
      const storyId = await saveGeneratedStoryToSupabase(story);
      await qc.invalidateQueries({ queryKey: ["chat-stories"] });
      setIsImportOpen(false);
      setOpenId(storyId);
      toast.success(`Imported “${story.title}” with ${story.lines.length} messages.`);
    } catch (error) {
      const friendly = describeUploadError(error);
      setImportError(friendly);
      if (/couldn't save|network problem/i.test(friendly)) {
        toast.error("Upload didn't save", { description: friendly });
      }
    } finally {
      setIsImporting(false);
      setImportStatus(null);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };

  const list = (stories.data ?? []).filter((s) => cat === "all" || s.category === cat);
  const open =
    list.find((s) => s.id === openId) ?? (stories.data ?? []).find((s) => s.id === openId);

  return (
    <div className="max-w-2xl mx-auto">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <MessageSquareText className="h-6 w-6 text-primary" /> Chat Stories
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Short stories told as texts. Tap through them one message at a time.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setIsImportOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-divider/70 bg-card/50 px-3 text-xs font-semibold text-muted-foreground transition hover:border-primary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">Upload story</span>
          </button>
          <button
            type="button"
            onClick={() => setIsGenOpen(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-primary bg-primary/10 px-4 text-xs font-bold text-primary transition hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Wand2 className="h-4 w-4 text-primary" />
            <span className="hidden sm:inline">Generate with AI</span>
            <span className="sm:hidden">Generate</span>
          </button>
        </div>
      </header>

      <Dialog
        open={isImportOpen}
        onOpenChange={(nextOpen) => {
          if (!isImporting) setIsImportOpen(nextOpen);
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto border border-divider/70 bg-background/95 backdrop-blur-2xl sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-left">
              <Upload className="h-5 w-5 text-primary" /> Upload a story
            </DialogTitle>
            <DialogDescription className="text-left">
              Upload story JSON or a plain-text script. Long scripts are welcome — books of 1,000+
              messages import fine. The story is saved under your account.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label
              htmlFor="story-upload-input"
              onDragOver={(event) => {
                event.preventDefault();
                if (!isImporting) setIsDragActive(true);
              }}
              onDragLeave={() => setIsDragActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragActive(false);
                const file = event.dataTransfer.files?.[0];
                if (file && !isImporting) void importStoryFile(file);
              }}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition ${isDragActive ? "border-primary bg-primary/10" : "border-divider/70 bg-card/50 hover:border-primary/50"} ${isImporting ? "pointer-events-none opacity-80" : ""}`}
            >
              <input
                id="story-upload-input"
                ref={importInputRef}
                type="file"
                accept="application/json,.json,text/plain,.txt,text/markdown,.md"
                disabled={isImporting}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importStoryFile(file);
                }}
                className="sr-only"
              />
              {isImporting ? (
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              ) : (
                <Upload className="h-5 w-5 text-primary" />
              )}
              <span className="text-xs font-semibold">
                {isImporting
                  ? (importStatus ?? "Importing…")
                  : "Choose a story file or drop it here"}
              </span>
              <span className="text-[11px] text-muted-foreground">
                JSON, .txt or .md — chapters via <span className="font-mono">## headings</span> or{" "}
                <span className="font-mono">---</span>
              </span>
            </label>
            <div className="rounded-xl border border-divider/60 bg-card/40 p-3 font-mono text-[10px] leading-relaxed text-muted-foreground">
              <p>{'{ "title": "Room 4B", "hook": "…", "language": "hi", "genre": "horror",'}</p>
              <p>{' "characters": [{ "id", "name", "role", "voice_profile" }],'}</p>
              <p>{' "chapters": [{ "title", "scenes": [{ "id", "narration", "messages":'}</p>
              <p>
                {
                  ' [{ "character_id", "text", "emotion": "whisper", "delay_ms": 900 }], "choice": { "options":'
                }
              </p>
              <p>{' [{ "label", "reply", "goto" }] } }] } }'}</p>
              <p className="mt-2 text-foreground/70">— or a text script —</p>
              <p>{"# The Wrong Number"}</p>
              <p>{"*The phone buzzes at 2:13 AM.*"}</p>
              <p>{"Asha: Hmm... who is this?"}</p>
              <p>{"Kabir: [sigh] You again?"}</p>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Text scripts support <span className="font-mono">Name: message</span> lines,{" "}
              <span className="font-mono">*narration*</span>,{" "}
              <span className="font-mono"># titles</span>, <span className="font-mono">---</span>{" "}
              between chapters, and voice effects like{" "}
              <span className="font-mono">[pause] [sigh] [laughs] [gasp] [whisper]…[/whisper]</span>
              . A JSON starting point lives at{" "}
              <span className="font-mono">src/data/room4b.json</span>.
            </p>
            {importError && <p className="text-xs font-semibold text-danger">{importError}</p>}
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setIsImportOpen(false)}
              disabled={isImporting}
              className="h-10 rounded-full border border-divider/70 px-4 text-sm font-semibold text-muted-foreground transition hover:text-foreground disabled:opacity-50"
            >
              Close
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isGenOpen}
        onOpenChange={(nextOpen) => {
          if (!isGenerating) setIsGenOpen(nextOpen);
        }}
      >
        <DialogContent
          className="max-h-[92dvh] overflow-y-auto border border-primary/25 bg-background/95 shadow-[var(--shadow-2)] backdrop-blur-2xl sm:rounded-2xl"
          onEscapeKeyDown={(event) => {
            if (isGenerating) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (isGenerating) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (isGenerating) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-left">
              <Wand2 className="h-5 w-5 text-primary" /> Make a chat story
            </DialogTitle>
            <DialogDescription className="text-left">
              Give the AI a premise. It will turn it into a branching conversation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="story-prompt" className="text-xs font-semibold">
                Your premise
              </label>
              <textarea
                id="story-prompt"
                value={genPrompt}
                onChange={(event) => setGenPrompt(event.target.value.slice(0, 500))}
                maxLength={500}
                minLength={4}
                rows={3}
                disabled={isGenerating}
                placeholder="A midnight elevator stops on a floor that shouldn't exist…"
                className="w-full resize-y rounded-xl border border-divider/70 bg-card/70 px-3 py-3 text-sm outline-none transition placeholder:text-muted-foreground/65 focus:border-divider focus:ring-2 focus:ring-border disabled:opacity-60"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>At least 4 characters</span>
                <span>{genPrompt.length}/500</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setGenPrompt(prompt)}
                    className="rounded-full border border-divider/70 bg-card/55 px-3 py-1.5 text-left text-[11px] text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset disabled={isGenerating} className="space-y-2">
                <legend className="mb-2 text-xs font-semibold">Genre</legend>
                <div className="flex flex-wrap gap-2">
                  {GENRES.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      aria-pressed={genCategory === genre}
                      onClick={() => setGenCategory(genre)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition ${genCategory === genre ? "border-primary/70 bg-primary/15 text-primary-contrast" : "border-divider/70 bg-card/50 text-muted-foreground hover:text-foreground"}`}
                    >
                      {genre}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset disabled={isGenerating} className="space-y-2">
                <legend className="mb-2 text-xs font-semibold">Story language</legend>
                <div className="flex gap-2">
                  {(["hi", "en"] as const).map((language) => (
                    <button
                      key={language}
                      type="button"
                      aria-pressed={genLang === language}
                      onClick={() => setGenLang(language)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${genLang === language ? "border-primary/70 bg-primary/15 text-primary-contrast" : "border-divider/70 bg-card/50 text-muted-foreground hover:text-foreground"}`}
                    >
                      {language === "hi" ? "हिंदी" : "English"}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <fieldset disabled={isGenerating} className="space-y-2">
              <legend className="mb-2 text-xs font-semibold">Story length</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(STORY_LENGTH_PLANS) as StoryLength[]).map((length) => {
                  const plan = STORY_LENGTH_PLANS[length];
                  const label =
                    length === "short"
                      ? "Short (~25)"
                      : length === "long"
                        ? "Long (~300)"
                        : "Epic (1000+)";
                  return (
                    <button
                      key={length}
                      type="button"
                      aria-pressed={genLength === length}
                      title={`${plan.targetLines[0]}–${plan.targetLines[1]} messages, takes ${plan.eta}`}
                      onClick={() => setGenLength(length)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${genLength === length ? "border-primary/70 bg-primary/15 text-primary-contrast" : "border-divider/70 bg-card/50 text-muted-foreground hover:text-foreground"}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Long and epic sagas are written chapter by chapter with a full cast — narrator,
                child, elders, and a young married couple — each with its own voice. Epic takes{" "}
                {STORY_LENGTH_PLANS.epic.eta}.
              </p>
            </fieldset>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setIsGenOpen(false)}
              disabled={isGenerating}
              className="h-10 rounded-full border border-divider/70 px-4 text-sm font-semibold text-muted-foreground transition hover:text-foreground disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={generateStory}
              disabled={isGenerating || genPrompt.trim().length < 4}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-5 text-sm font-bold text-primary-foreground transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              {isGenerating ? (genProgress ?? "Creating story…") : "Create story"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 mb-4">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`shrink-0 px-4 h-9 rounded-full text-sm font-semibold capitalize ${
              cat === c ? "bg-primary text-primary-foreground" : "glass"
            }`}
          >
            {c}
          </button>
        ))}
        {user && (stories.data ?? []).some((s) => s.created_by === user.id) && (
          <button
            type="button"
            onClick={() => setIsDeleteAllOpen(true)}
            className="shrink-0 px-4 h-9 rounded-full text-sm font-semibold text-destructive-foreground/80 glass"
          >
            Delete mine
          </button>
        )}
      </div>

      {stories.isLoading && <p className="text-sm text-muted-foreground">Loading stories…</p>}
      {stories.isError && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
        >
          <p className="text-sm font-semibold">Stories couldn’t be loaded.</p>
          <button
            type="button"
            onClick={() => stories.refetch()}
            className="mt-2 text-xs font-semibold underline underline-offset-4"
          >
            Try again
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((s, i) => (
          <motion.div
            key={s.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            className="relative min-h-[132px] overflow-hidden rounded-2xl"
            style={{ background: s.gradient }}
          >
            <div className="pointer-events-none absolute inset-0 bg-overlay/25" />
            <button
              type="button"
              aria-label={`Read ${s.title}`}
              onClick={() => setOpenId(s.id)}
              className="absolute inset-0 z-0 flex w-full flex-col justify-between p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <div className="relative">
                <div className="flex items-start gap-2">
                  <span className="text-2xl">{s.emoji}</span>
                  <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-foreground/20">
                    {s.category}
                  </span>
                </div>
                <h2 className="mt-2 font-extrabold leading-tight">
                  {s.slug === "room-4b" ? ROOM_4B_TITLE.en : s.title}
                </h2>
                <p className="text-xs opacity-85 mt-1 line-clamp-2">
                  {s.slug === "room-4b" ? ROOM_4B_HOOK.en : s.hook}
                </p>
              </div>
              <span className="relative inline-flex items-center gap-1 font-semibold text-xs">
                <Play className="h-3.5 w-3.5" /> Read
              </span>
            </button>
            <div className="absolute bottom-3 right-3 z-10 flex items-center gap-3 text-xs">
              {user && s.created_by === user.id && (
                <button
                  type="button"
                  aria-label={`Delete ${s.title}`}
                  title="Delete this story"
                  onClick={() => setStoryToDelete(s)}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-overlay/25 px-2 text-destructive-foreground transition hover:bg-overlay/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
              <button
                type="button"
                aria-pressed={likes.data?.has(s.id) ?? false}
                onClick={() => toggleLike(s.id)}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-overlay/25 px-2 transition hover:bg-overlay/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Heart className={`h-3.5 w-3.5 ${likes.data?.has(s.id) ? "fill-current" : ""}`} />
                {likes.data?.has(s.id) ? "Liked" : "Like"}
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      <AlertDialog
        open={!!storyToDelete}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isDeletingStory) setStoryToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this story?</AlertDialogTitle>
            <AlertDialogDescription>
              “{storyToDelete?.title}” and its story lines, choices, and likes will be permanently
              removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingStory}>Cancel</AlertDialogCancel>
            <button
              type="button"
              onClick={deleteStory}
              disabled={isDeletingStory}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isDeletingStory && <Loader2 className="h-4 w-4 animate-spin" />}
              {isDeletingStory ? "Deleting…" : "Delete story"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={isDeleteAllOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isDeletingAll) setIsDeleteAllOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all your stories?</AlertDialogTitle>
            <AlertDialogDescription>
              Every story you created — and all their lines, choices, and likes — will be
              permanently removed. Stories by other authors stay. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingAll}>Cancel</AlertDialogCancel>
            <button
              type="button"
              onClick={deleteAllMyStories}
              disabled={isDeletingAll}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isDeletingAll && <Loader2 className="h-4 w-4 animate-spin" />}
              {isDeletingAll ? "Deleting…" : "Delete all mine"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {openId && (lines.isLoading || choices.isLoading) && !lines.isError && !choices.isError && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-5 z-[140] mx-auto flex max-w-md items-center justify-center gap-2 rounded-xl border border-divider/70 bg-background/95 p-4 shadow-xl backdrop-blur"
        >
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <p className="text-xs font-semibold">Opening story…</p>
        </div>
      )}
      {openId && (lines.isError || choices.isError) && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-5 z-[140] mx-auto max-w-md rounded-xl border border-destructive/35 bg-background/95 p-4 shadow-xl backdrop-blur"
        >
          <p className="text-sm font-semibold">This story couldn’t be opened.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {lines.error instanceof Error
              ? lines.error.message
              : choices.error instanceof Error
                ? choices.error.message
                : "Please try again."}
          </p>
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              onClick={() => {
                void lines.refetch();
                void choices.refetch();
              }}
              className="text-xs font-semibold underline underline-offset-4"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => setOpenId(null)}
              className="text-xs font-semibold text-muted-foreground"
            >
              Close
            </button>
          </div>
        </div>
      )}
      {open && lines.isSuccess && choices.isSuccess && (
        <ChatStoryPlayer
          key={open.id}
          story={open}
          lines={lines.data}
          choices={choices.data}
          liked={!!likes.data?.has(open.id)}
          onLike={() => toggleLike(open.id)}
          onClose={() => setOpenId(null)}
          initialLanguage={generatedStoryId === open.id ? generatedLanguage : "hi"}
        />
      )}
    </div>
  );
}
