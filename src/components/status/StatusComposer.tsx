import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  Check,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Music2,
  Pause,
  Pipette,
  Play,
  Search,
  Type,
  Users,
  X,
} from "lucide-react";
import { FullScreenLayer } from "@/components/FullScreenLayer";
import { GifPicker } from "@/components/GifPicker";
import { CloseButton } from "@/components/ui/close-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { NowPlayingCard, UserStatusPill } from "@/components/status/UserStatusPill";
import { MusicStatusBar } from "@/components/status/MusicStatusBar";
import {
  NOTE_BUBBLE_COLORS,
  STATUS_MAX,
  STATUS_TTL_MS,
  STATUS_VISIBILITIES,
  clearMyStatus,
  clearsInLabel,
  fetchUserStatuses,
  isValidBubbleColor,
  loadMyBubbleColor,
  noteBubbleForeground,
  saveMyBubbleColor,
  saveMyStatus,
  statusVisibilityLabel,
  type StatusTrack,
  type StatusVisibility,
  type UserStatus,
} from "@/lib/user-status";
import { searchAppleSongs, type ResolvedMusicTrack } from "@/lib/music-resolve";

type Panel = "location" | "music" | "visibility" | null;

/**
 * The status composer: one line at 21/700, a live preview of the pill and the
 * now-playing card, four toggles, who can see it, and one accent button. It is
 * a screen, not a sheet, so the keyboard never covers the Set status action.
 */
export function StatusComposer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const wasOpen = useRef(false);

  const [body, setBody] = useState("");
  const [location, setLocation] = useState("");
  const [track, setTrack] = useState<StatusTrack | null>(null);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<StatusVisibility>("everyone");
  const [live, setLive] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [musicTitle, setMusicTitle] = useState("");
  const [musicArtist, setMusicArtist] = useState("");
  const [musicLive, setMusicLive] = useState(true);
  const [bubbleColor, setBubbleColor] = useState<string | null>(null);
  const [songQuery, setSongQuery] = useState("");
  const [songResults, setSongResults] = useState<ResolvedMusicTrack[]>([]);
  const [songSearching, setSongSearching] = useState(false);
  const [songSearched, setSongSearched] = useState(false);
  const [selectedSong, setSelectedSong] = useState<ResolvedMusicTrack | null>(null);
  const [playingPreviewKey, setPlayingPreviewKey] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const mineQuery = useQuery({
    queryKey: ["my-status", user?.id ?? "none"],
    queryFn: async () => {
      if (!user) return null;
      const map = await fetchUserStatuses([user.id]);
      return map[user.id] ?? null;
    },
    enabled: !!user && open,
  });

  // Hydrate once per open, after the read settles, never on a background
  // refetch while the person is typing.
  useEffect(() => {
    if (!open) {
      wasOpen.current = false;
      return;
    }
    if (!mineQuery.isFetched || wasOpen.current) return;
    wasOpen.current = true;
    const current = mineQuery.data ?? null;
    setBody(current?.body ?? "");
    setLocation(current?.location ?? "");
    setTrack(current?.track ?? null);
    setGifUrl(current?.gifUrl ?? null);
    setVisibility(current?.visibility ?? "everyone");
    setLive(current?.live ?? false);
    setMusicTitle(current?.track?.title ?? "");
    setMusicArtist(current?.track?.artist ?? "");
    setMusicLive(current?.track?.live ?? true);
    setBubbleColor(current?.bubbleColor ?? loadMyBubbleColor(user?.id));
    setPanel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mineQuery.isFetched, mineQuery.data]);

  const stopPreview = () => {
    previewAudioRef.current?.pause();
    previewAudioRef.current = null;
    setPlayingPreviewKey(null);
  };
  useEffect(() => stopPreview, []);

  // Debounced real library search while the music panel is open.
  useEffect(() => {
    if (panel !== "music") return;
    const query = songQuery.trim();
    if (!query) {
      setSongResults([]);
      setSongSearching(false);
      setSongSearched(false);
      return;
    }
    let cancelled = false;
    setSongSearching(true);
    const timer = window.setTimeout(async () => {
      const results = await searchAppleSongs(query, 12);
      if (cancelled) return;
      setSongResults(results);
      setSongSearching(false);
      setSongSearched(true);
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [panel, songQuery]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !panel) onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, panel, onOpenChange]);

  if (!user) return null;

  const existing = mineQuery.data ?? null;
  const trimmedTrack = track?.title.trim() ? track : null;
  const previewStatus: UserStatus | null =
    body.trim() || location.trim() || trimmedTrack || gifUrl
      ? {
          userId: user.id,
          body: body.trim(),
          location: location.trim() || null,
          track: trimmedTrack,
          bubbleColor,
          gifUrl,
          visibility,
          live,
          expiresAt: live ? null : new Date(Date.now() + STATUS_TTL_MS).toISOString(),
          updatedAt: new Date().toISOString(),
        }
      : null;
  const canSave = Boolean(previewStatus);

  const closePanel = () => {
    stopPreview();
    setPanel(null);
  };

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await saveMyStatus(user.id, {
        body,
        location: location || null,
        track: trimmedTrack,
        bubbleColor,
        gifUrl,
        visibility,
        live,
      });
      saveMyBubbleColor(user.id, bubbleColor);
      void qc.invalidateQueries({ queryKey: ["user-statuses"] });
      void qc.invalidateQueries({ queryKey: ["my-status", user.id] });
      toast.success("Status set");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save your status.");
    } finally {
      setSaving(false);
    }
  };

  const clear = async () => {
    if (!existing || clearing) return;
    setClearing(true);
    try {
      await clearMyStatus(user.id);
      void qc.invalidateQueries({ queryKey: ["user-statuses"] });
      void qc.invalidateQueries({ queryKey: ["my-status", user.id] });
      toast.success("Status cleared");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't clear your status.");
    } finally {
      setClearing(false);
    }
  };

  const pickGif = (marker: string) => {
    const match = /!\[gif\]\((https:\/\/[^)\s]+)\)/i.exec(marker);
    if (match?.[1]) {
      setGifUrl(match[1]);
      setGifOpen(false);
    }
  };

  const openMusic = () => {
    setMusicTitle(track?.title ?? "");
    setMusicArtist(track?.artist ?? "");
    setMusicLive(track?.live ?? true);
    setSongQuery(track ? `${track.title} ${track.artist ?? ""}`.trim() : "");
    setSelectedSong(
      track?.previewUrl
        ? {
            title: track.title,
            artist: track.artist,
            artwork: track.artworkUrl,
            preview: track.previewUrl,
            url: null,
            duration: null,
          }
        : null,
    );
    setPanel("music");
  };

  const songKey = (song: ResolvedMusicTrack) =>
    `${song.title}|${song.artist ?? ""}|${song.preview ?? "no-preview"}`;

  const toggleSongPreview = (song: ResolvedMusicTrack) => {
    const key = songKey(song);
    if (playingPreviewKey === key) {
      stopPreview();
      return;
    }
    stopPreview();
    if (!song.preview) {
      toast.info("No preview available for this song");
      return;
    }
    const audio = new Audio(song.preview);
    audio.volume = 0.7;
    audio.onended = () => setPlayingPreviewKey(null);
    previewAudioRef.current = audio;
    void audio
      .play()
      .then(() => setPlayingPreviewKey(key))
      .catch(() => {
        previewAudioRef.current = null;
        toast.error("Couldn't play that preview");
      });
  };

  const pickSong = (song: ResolvedMusicTrack) => {
    setSelectedSong(song);
    setMusicTitle(song.title);
    setMusicArtist(song.artist ?? "");
  };

  const applyMusic = () => {
    stopPreview();
    if (selectedSong) {
      setTrack({
        title: selectedSong.title,
        artist: selectedSong.artist,
        artworkUrl: selectedSong.artwork,
        previewUrl: selectedSong.preview,
        live: musicLive,
      });
      closePanel();
      return;
    }
    const title = musicTitle.trim();
    if (!title) {
      setTrack(null);
      closePanel();
      return;
    }
    const unchanged =
      track && track.title.trim() === title && (track.artist ?? "") === musicArtist.trim();
    setTrack({
      title,
      artist: musicArtist.trim() || null,
      artworkUrl: unchanged ? (track?.artworkUrl ?? null) : null,
      previewUrl: unchanged ? (track?.previewUrl ?? null) : null,
      live: musicLive,
    });
    closePanel();
  };

  const formatDuration = (ms: number | null) => {
    if (!ms) return null;
    const total = Math.round(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  const tileBase =
    "flex min-h-[86px] flex-col items-start justify-between rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

  const bubblePreviewText =
    body.trim().split("\n")[0]?.trim() || trimmedTrack?.title || location.trim() || "Your note";

  const tiles = [
    {
      id: "text",
      icon: Type,
      label: "Text",
      on: Boolean(body.trim()),
      hint: body.trim() ? "Added" : "Write a line",
      onClick: () => inputRef.current?.focus(),
    },
    {
      id: "location",
      icon: MapPin,
      label: "Location",
      on: Boolean(location.trim()),
      hint: location.trim() || "Add a place",
      onClick: () => setPanel("location"),
    },
    {
      id: "music",
      icon: Music2,
      label: "Music",
      on: Boolean(trimmedTrack),
      hint: trimmedTrack?.title || "Add a track",
      onClick: openMusic,
    },
    {
      id: "gif",
      icon: ImageIcon,
      label: "GIF",
      on: Boolean(gifUrl),
      hint: gifUrl ? "Attached" : "Pick a GIF",
      onClick: () => setGifOpen(true),
    },
  ] as const;

  return (
    <FullScreenLayer open={open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Status"
        className="fixed inset-0 z-[45] flex flex-col bg-background text-foreground"
      >
        <header
          className="flex h-14 shrink-0 items-center justify-between border-b border-divider px-3"
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 0.25rem)" }}
        >
          <CloseButton aria-label="Close status" onClick={() => onOpenChange(false)} />
          <h1 className="text-[15px] font-bold tracking-tight">Status</h1>
          <span className="w-9" aria-hidden="true" />
        </header>

        <div className="relative min-h-0 flex-1">
          <div className="h-full overflow-y-auto overscroll-contain px-5 pb-32 pt-5">
            <input
              ref={inputRef}
              value={body}
              onChange={(event) => setBody(event.target.value.slice(0, STATUS_MAX))}
              maxLength={STATUS_MAX}
              placeholder="What's your status?"
              aria-label="Status line"
              autoFocus
              className="h-12 w-full border-0 bg-transparent p-0 text-[21px] font-bold tracking-[-0.01em] text-foreground outline-none placeholder:text-muted-foreground/60"
            />
            <p className="mt-1 text-right text-[11px] tabular-nums text-muted-foreground">
              {body.length}/{STATUS_MAX}
            </p>

            <section
              aria-label="Status preview"
              className="mt-5 rounded-2xl border border-divider bg-surface-2/40 p-4"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Preview
              </p>
              <div className="mt-3">
                {previewStatus ? (
                  previewStatus.track ? (
                    <MusicStatusBar status={previewStatus} />
                  ) : (
                    <UserStatusPill status={previewStatus} />
                  )
                ) : (
                  <p className="text-[13px] text-muted-foreground">Your status will appear here.</p>
                )}
              </div>
              {trimmedTrack ? (
                <div className="mt-3">
                  <NowPlayingCard track={trimmedTrack} />
                </div>
              ) : null}
            </section>

            <div className="mt-5 grid grid-cols-2 gap-2">
              {tiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  aria-pressed={tile.on}
                  className={cn(
                    tileBase,
                    tile.on
                      ? "border-primary/50 bg-primary/[0.07]"
                      : "border-divider bg-foreground/[0.03] hover:bg-foreground/[0.06]",
                  )}
                >
                  <span className="flex w-full items-center justify-between">
                    <tile.icon
                      className={cn("h-5 w-5", tile.on ? "text-primary" : "text-muted-foreground")}
                      aria-hidden="true"
                    />
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        tile.on ? "bg-primary" : "bg-foreground/15",
                      )}
                      aria-hidden="true"
                    />
                  </span>
                  <span>
                    <span className="block text-[13px] font-bold text-foreground">
                      {tile.label}
                    </span>
                    <span className="mt-0.5 block max-w-full truncate text-[11px] text-muted-foreground">
                      {tile.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <section
              aria-label="Note bubble colour"
              className="mt-5 rounded-2xl border border-divider p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-foreground">Note bubble</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    Solid colour of your note in Messages.
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="relative inline-flex max-w-[150px] shrink-0 items-center justify-center rounded-[16px] px-3 py-1.5 text-center shadow-sm"
                  style={{
                    backgroundColor: bubbleColor ?? "var(--primary)",
                    color: bubbleColor
                      ? noteBubbleForeground(bubbleColor)
                      : "var(--primary-foreground)",
                  }}
                >
                  <span className="truncate text-[12px] font-extrabold leading-tight">
                    {bubblePreviewText}
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-[3px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-inherit"
                  />
                </span>
              </div>
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBubbleColor(null)}
                  aria-pressed={!bubbleColor}
                  aria-label="Automatic bubble colour"
                  className={cn(
                    "grid h-9 w-9 place-items-center rounded-full border text-[9px] font-extrabold uppercase tracking-wide transition-transform active:scale-90",
                    !bubbleColor
                      ? "border-foreground ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : "border-divider text-muted-foreground hover:text-foreground",
                  )}
                  style={{
                    background: "conic-gradient(#ff8a00,#ff2e7e,#7c5cff,#0bb8a6,#3d8bff,#ff8a00)",
                  }}
                >
                  <span className="rounded-full bg-background/85 px-1 py-0.5 text-foreground">
                    Auto
                  </span>
                </button>
                {NOTE_BUBBLE_COLORS.map((color) => {
                  const active = bubbleColor?.toLowerCase() === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setBubbleColor(color)}
                      aria-pressed={active}
                      aria-label={`Bubble colour ${color}`}
                      className={cn(
                        "grid h-9 w-9 place-items-center rounded-full transition-transform active:scale-90",
                        active && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                      )}
                      style={{ backgroundColor: color }}
                    >
                      {active ? (
                        <Check
                          className="h-4 w-4"
                          strokeWidth={3}
                          style={{ color: noteBubbleForeground(color) }}
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
                <label
                  className={cn(
                    "relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground transition-colors hover:text-foreground",
                    bubbleColor &&
                      !NOTE_BUBBLE_COLORS.some((color) => color === bubbleColor.toLowerCase()) &&
                      "border-foreground ring-2 ring-primary ring-offset-2 ring-offset-background",
                  )}
                  aria-label="Custom bubble colour"
                >
                  <Pipette className="h-4 w-4" aria-hidden="true" />
                  <input
                    type="color"
                    value={isValidBubbleColor(bubbleColor) ? bubbleColor : "#ff8a00"}
                    onChange={(event) => setBubbleColor(event.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                    aria-label="Pick a custom bubble colour"
                  />
                </label>
                {bubbleColor ? (
                  <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                    {bubbleColor}
                  </span>
                ) : null}
              </div>
            </section>

            <button
              type="button"
              onClick={() => setPanel("visibility")}
              className="mt-5 flex min-h-12 w-full items-center gap-3 rounded-xl border border-divider px-3 text-left"
            >
              <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-semibold text-foreground">
                  Who can see this
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {statusVisibilityLabel(visibility)}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </button>

            <div className="mt-3 flex min-h-12 items-center gap-3 rounded-xl border border-divider px-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-semibold text-foreground">
                  Keep it live
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {clearsInLabel(live ? null : new Date(Date.now() + STATUS_TTL_MS).toISOString())}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={live}
                aria-label="Keep status live"
                onClick={() => setLive((value) => !value)}
                className={cn(
                  "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                  live ? "bg-primary" : "bg-foreground/15",
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 h-5 w-5 rounded-full bg-background transition-transform",
                    live ? "translate-x-6" : "translate-x-1",
                  )}
                />
              </button>
            </div>

            {existing ? (
              <button
                type="button"
                onClick={() => void clear()}
                disabled={clearing}
                className="mx-auto mt-5 block min-h-10 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-danger disabled:opacity-50"
              >
                {clearing ? "Clearing…" : "Clear status"}
              </button>
            ) : null}
          </div>

          <div
            className="absolute inset-x-0 bottom-0 border-t border-divider bg-background px-4 pt-3"
            style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 0.75rem)" }}
          >
            <Button
              type="button"
              onClick={() => void save()}
              disabled={!canSave || saving}
              className="h-12 w-full rounded-full bg-primary text-[15px] font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
            >
              {saving ? "Setting…" : "Set status"}
            </Button>
          </div>

          {/* Local panels sit above the composer; the shared GIF picker opens
              its own sheet (z-50), so the composer stays at z-45 under it. */}
          {panel ? (
            <div
              className="absolute inset-0 z-10 flex flex-col justify-end bg-overlay/60"
              onClick={closePanel}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={
                  panel === "location"
                    ? "Location"
                    : panel === "music"
                      ? "Music"
                      : "Who can see this"
                }
                className="max-h-[80%] overflow-y-auto rounded-t-3xl border-t border-divider bg-background px-5 pb-[max(env(safe-area-inset-bottom,0px),1rem)] pt-3"
                onClick={(event) => event.stopPropagation()}
              >
                <div
                  className="mx-auto mb-4 h-1 w-10 rounded-full bg-foreground/20"
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between">
                  <p className="text-[15px] font-bold text-foreground">
                    {panel === "location"
                      ? "Location"
                      : panel === "music"
                        ? "Music"
                        : "Who can see this"}
                  </p>
                  <button
                    type="button"
                    onClick={closePanel}
                    aria-label="Close"
                    className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {panel === "location" ? (
                  <div className="mt-4">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Where are you?
                    </label>
                    <Input
                      value={location}
                      onChange={(event) => setLocation(event.target.value.slice(0, 60))}
                      placeholder="Somewhere in the world"
                      className="mt-2 h-11 rounded-xl border-divider bg-surface-2 text-[14px]"
                      autoFocus
                    />
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        onClick={closePanel}
                        className="h-11 flex-1 rounded-full bg-primary font-bold text-primary-foreground"
                      >
                        Use this place
                      </Button>
                      {location ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setLocation("")}
                          className="h-11 rounded-full border-divider"
                        >
                          Clear
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {panel === "music" ? (
                  <div className="mt-4 space-y-3">
                    <div>
                      <label
                        htmlFor="status-song-search"
                        className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
                      >
                        Search the library
                      </label>
                      <div className="relative mt-2">
                        <Search
                          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          id="status-song-search"
                          value={songQuery}
                          onChange={(event) => setSongQuery(event.target.value)}
                          placeholder="Song or artist — e.g. Blinding Lights"
                          className="h-11 rounded-xl border-divider bg-surface-2 pl-9 text-[14px]"
                          autoFocus
                        />
                        {songSearching ? (
                          <Loader2
                            className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                    </div>

                    {songSearching && songResults.length === 0 ? (
                      <p className="flex items-center gap-2 rounded-xl border border-divider px-3 py-3 text-[12.5px] text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Finding real songs…
                      </p>
                    ) : songSearched && songResults.length === 0 && songQuery.trim() ? (
                      <p className="rounded-xl border border-divider px-3 py-3 text-[12.5px] text-muted-foreground">
                        No songs found for “{songQuery.trim().slice(0, 40)}”. Try another title, or
                        add it manually below.
                      </p>
                    ) : songResults.length > 0 ? (
                      <ul
                        className="max-h-[300px] space-y-1.5 overflow-y-auto pr-0.5"
                        aria-label="Song results"
                      >
                        {songResults.map((song) => {
                          const key = songKey(song);
                          const isSelected = selectedSong !== null && songKey(selectedSong) === key;
                          const isPlaying = playingPreviewKey === key;
                          const duration = formatDuration(song.duration);
                          return (
                            <li
                              key={key}
                              className={cn(
                                "flex items-center gap-2.5 rounded-xl border px-2 py-2 transition-colors",
                                isSelected
                                  ? "border-primary/60 bg-primary/[0.07]"
                                  : "border-divider hover:bg-surface-2",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => toggleSongPreview(song)}
                                disabled={!song.preview}
                                aria-label={
                                  isPlaying
                                    ? `Pause preview of ${song.title}`
                                    : `Play preview of ${song.title}`
                                }
                                aria-pressed={isPlaying}
                                className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-2 text-muted-foreground transition-transform active:scale-95 disabled:opacity-60"
                              >
                                {song.artwork ? (
                                  <img
                                    src={song.artwork}
                                    alt=""
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Music2 className="h-5 w-5" aria-hidden="true" />
                                )}
                                <span className="absolute inset-0 grid place-items-center bg-background/45 text-foreground">
                                  {isPlaying ? (
                                    <Pause
                                      className="h-4.5 w-4.5"
                                      fill="currentColor"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Play
                                      className="ml-0.5 h-4.5 w-4.5"
                                      fill="currentColor"
                                      aria-hidden="true"
                                    />
                                  )}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => pickSong(song)}
                                aria-pressed={isSelected}
                                className="min-w-0 flex-1 text-left focus-visible:outline-none"
                              >
                                <span className="block truncate text-[13.5px] font-bold text-foreground">
                                  {song.title}
                                </span>
                                <span className="block truncate text-[11.5px] text-muted-foreground">
                                  {song.artist || "Unknown artist"}
                                  {duration ? ` · ${duration}` : ""}
                                  {song.preview ? "" : " · No preview"}
                                </span>
                              </button>
                              {isSelected ? (
                                <span
                                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                                  aria-hidden="true"
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                </span>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={musicLive}
                      onClick={() => setMusicLive((value) => !value)}
                      className="flex min-h-11 w-full items-center justify-between rounded-xl border border-divider px-3 text-left"
                    >
                      <span className="text-[13px] font-semibold text-foreground">Playing now</span>
                      <span
                        className={cn(
                          "relative h-6 w-10 rounded-full transition-colors",
                          musicLive ? "bg-primary" : "bg-foreground/15",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-1 h-4 w-4 rounded-full bg-background transition-transform",
                            musicLive ? "translate-x-5" : "translate-x-1",
                          )}
                        />
                      </span>
                    </button>

                    <div className="border-t border-divider pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Can't find it? Add manually
                      </p>
                      <div className="mt-2 space-y-2">
                        <Input
                          value={musicTitle}
                          onChange={(event) => {
                            setMusicTitle(event.target.value.slice(0, 80));
                            setSelectedSong(null);
                          }}
                          placeholder="Song title"
                          aria-label="Song title (manual)"
                          className="h-11 rounded-xl border-divider bg-surface-2 text-[14px]"
                        />
                        <Input
                          value={musicArtist}
                          onChange={(event) => {
                            setMusicArtist(event.target.value.slice(0, 80));
                            setSelectedSong(null);
                          }}
                          placeholder="Artist (optional)"
                          aria-label="Artist (manual)"
                          className="h-11 rounded-xl border-divider bg-surface-2 text-[14px]"
                        />
                      </div>
                    </div>

                    <Button
                      type="button"
                      onClick={applyMusic}
                      className="h-11 w-full rounded-full bg-primary font-bold text-primary-foreground"
                    >
                      {selectedSong
                        ? `Use “${selectedSong.title.slice(0, 32)}”`
                        : musicTitle.trim()
                          ? "Use this track"
                          : "Remove track"}
                    </Button>
                  </div>
                ) : null}

                {panel === "visibility" ? (
                  <div className="mt-4 space-y-1.5">
                    {STATUS_VISIBILITIES.map((option) => {
                      const Icon =
                        option.id === "everyone" ? Globe : option.id === "nobody" ? X : Users;
                      const active = visibility === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            setVisibility(option.id);
                            closePanel();
                          }}
                          aria-pressed={active}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left",
                            active
                              ? "border-primary/60 bg-primary/[0.07]"
                              : "border-divider hover:bg-surface-2",
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active ? "text-primary" : "text-muted-foreground",
                            )}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-semibold text-foreground">
                              {option.label}
                            </span>
                            <span className="block text-[11px] text-muted-foreground">
                              {option.hint}
                            </span>
                          </span>
                          {active ? (
                            <ChevronDown className="h-4 w-4 text-primary" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <GifPicker
        open={gifOpen}
        onOpenChange={setGifOpen}
        hideTrigger
        initialTab="gifs"
        onSelect={pickGif}
      />
    </FullScreenLayer>
  );
}
