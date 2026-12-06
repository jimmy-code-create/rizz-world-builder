import { useMemo, useState } from "react";
import { Download, ExternalLink, FileText, Forward, Image as ImageIcon, Link2, Music, Play, Mic } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { asChatFileCard } from "@/lib/chat-files";
import { toast } from "@/lib/toast";

type DmMediaRow = {
  id: string;
  body: string | null;
  attachment_url: string | null;
  audio_url?: string | null;
  card?: unknown;
  created_at: string;
};

type TabId = "photos" | "files" | "links" | "voice" | "music";

const TABS: Array<{ id: TabId; label: string; icon: typeof ImageIcon }> = [
  { id: "photos", label: "Photos", icon: ImageIcon },
  { id: "files", label: "Files", icon: FileText },
  { id: "links", label: "Links", icon: Link2 },
  { id: "voice", label: "Voice", icon: Mic },
  { id: "music", label: "Music", icon: Music },
];

const LINK_RE = /https?:\/\/[^\s<>"')]+/gi;

function isAudioUrl(url: string) {
  return /\.(mp3|m4a|aac|ogg|wav|opus)(\?|$)/i.test(url);
}

/**
 * Everything the two of you have shared, grouped the way a profile's media tab
 * is grouped. It reads the already-loaded thread — no extra request, and no
 * database table to migrate.
 */
export function SharedMediaSheet({
  open,
  onOpenChange,
  messages,
  onJump,
  onForward,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messages: DmMediaRow[];
  onJump: (messageId: string) => void;
  onForward: (input: { body: string; attachmentUrl?: string | null }) => void;
}) {
  const [tab, setTab] = useState<TabId>("photos");
  const [lightbox, setLightbox] = useState<{ id: string; url: string } | null>(null);

  const buckets = useMemo(() => {
    const photos: Array<{ id: string; url: string }> = [];
    const files: Array<{ id: string; name: string; url: string; size?: number }> = [];
    const links: Array<{ id: string; url: string }> = [];
    const voice: Array<{ id: string; url: string }> = [];
    const music: Array<{ id: string; url: string }> = [];
    const seen = new Set<string>();

    for (const row of messages) {
      if (row.audio_url) voice.push({ id: row.id, url: row.audio_url });
      const file = asChatFileCard(row.card);
      if (file) {
        files.push({ id: row.id, name: file.name, url: file.url, size: file.size });
      } else if (row.attachment_url) {
        if (isAudioUrl(row.attachment_url)) music.push({ id: row.id, url: row.attachment_url });
        else if (!row.attachment_url.match(/\.(pdf|docx?|xlsx?|zip|txt|csv)(\?|$)/i)) {
          photos.push({ id: row.id, url: row.attachment_url });
        } else {
          files.push({
            id: row.id,
            name: decodeURIComponent(row.attachment_url.split("/").pop() ?? "File"),
            url: row.attachment_url,
          });
        }
      }
      for (const match of (row.body ?? "").matchAll(LINK_RE)) {
        const url = match[0];
        if (seen.has(url) || url.includes("/storage/v1/object/")) continue;
        seen.add(url);
        links.push({ id: `${row.id}-${links.length}`, url });
      }
    }
    return { photos, files, links, voice, music };
  }, [messages]);

  const empty = {
    photos: "No photos yet.",
    files: "No files yet.",
    links: "No links yet.",
    voice: "No voice notes yet.",
    music: "No music yet.",
  }[tab];

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="glass-strong max-h-[86dvh] rounded-t-3xl border-divider pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-xl">Shared with you</SheetTitle>
          </SheetHeader>

          <div
            role="tablist"
            aria-label="Shared media"
            className="mt-3 flex gap-1 overflow-x-auto rounded-xl border border-divider bg-surface-2 p-1"
          >
            {TABS.map(({ id, label, icon: Icon }) => {
              const count = buckets[id].length;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-semibold transition-colors ${
                    tab === id
                      ? "border border-divider bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                  {count > 0 && <span className="tabular-nums opacity-60">{count}</span>}
                </button>
              );
            })}
          </div>

          <div className="mt-3 max-h-[58dvh] overflow-y-auto overscroll-contain pr-1">
            {buckets[tab].length === 0 ? (
              <p className="rounded-2xl border border-divider bg-foreground/[0.02] px-4 py-10 text-center text-[12.5px] text-muted-foreground">
                {empty}
              </p>
            ) : tab === "photos" ? (
              <div className="grid grid-cols-3 gap-1.5">
                {buckets.photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightbox(photo)}
                    className="relative aspect-square overflow-hidden rounded-xl bg-surface-2"
                  >
                    <img
                      src={photo.url}
                      alt="Shared photo"
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : tab === "links" ? (
              <div className="space-y-1.5">
                {buckets.links.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center gap-2 rounded-xl border border-divider px-3 py-2.5"
                  >
                    <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-w-0 flex-1 truncate text-[12.5px] text-primary hover:underline"
                    >
                      {link.url}
                    </a>
                    <button
                      type="button"
                      aria-label="Forward link"
                      onClick={() => {
                        onForward({ body: link.url });
                        onOpenChange(false);
                      }}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5"
                    >
                      <Forward className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : tab === "files" ? (
              <div className="space-y-1.5">
                {buckets.files.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center gap-2 rounded-xl border border-divider px-3 py-2.5"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold">{file.name}</p>
                      {file.size ? (
                        <p className="text-[10.5px] text-muted-foreground">
                          {Math.max(1, Math.round(file.size / 1024))} KB
                        </p>
                      ) : null}
                    </div>
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${file.name}`}
                      className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                {buckets[tab].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2 rounded-xl border border-divider px-3 py-2.5"
                  >
                    {tab === "voice" ? (
                      <Mic className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <Music className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <audio controls preload="none" src={item.url} className="h-8 min-w-0 flex-1" />
                    <button
                      type="button"
                      onClick={() => onJump(item.id)}
                      aria-label="Open in conversation"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5"
                    >
                      <Play className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shared photo"
          className="fixed inset-0 z-[110] flex flex-col bg-black/92"
          onClick={() => setLightbox(null)}
        >
          <div className="flex items-center justify-between gap-2 p-3" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white"
            >
              Close
            </button>
            <div className="flex items-center gap-2">
              <a
                href={lightbox.url}
                download
                onClick={() => toast.success("Saving photo")}
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white"
                aria-label="Save photo"
              >
                <Download className="h-5 w-5" />
              </a>
              <button
                type="button"
                onClick={() => {
                  onForward({ body: "", attachmentUrl: lightbox.url });
                  setLightbox(null);
                  onOpenChange(false);
                }}
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white"
                aria-label="Forward photo"
              >
                <Forward className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-3">
            <img
              src={lightbox.url}
              alt="Shared photo"
              className="max-h-full max-w-full rounded-xl object-contain"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              onJump(lightbox.id);
              setLightbox(null);
              onOpenChange(false);
            }}
            className="m-3 rounded-full bg-white/10 px-4 py-3 text-xs font-semibold text-white"
          >
            Open in conversation
          </button>
        </div>
      )}
    </>
  );
}
