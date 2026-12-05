import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Hash,
  Loader2,
  Megaphone,
  MessagesSquare,
  Mic,
  Plus,
  Trash2,
  Volume2,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { RealmCategory, RealmRoom, RealmRoomKind } from "@/lib/realms";

const KIND_META: Record<RealmRoomKind, { label: string; icon: typeof Hash }> = {
  text: { label: "Text", icon: Hash },
  announcement: { label: "Announcement", icon: Megaphone },
  voice: { label: "Voice", icon: Volume2 },
  forum: { label: "Forum", icon: MessagesSquare },
};

const CREATE_KINDS: RealmRoomKind[] = ["text", "announcement", "voice", "forum"];

type RealmChannelsManagerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  realmName: string;
  realmIconUrl?: string | null;
  realmAccent?: string | null;
  /** "Owner", "Moderator" — the badge beside the title. */
  roleLabel: string;
  rooms: RealmRoom[];
  categories: RealmCategory[];
  canModerate: boolean;
  loading?: boolean;
  onCreateRoom: (input: {
    name: string;
    kind: RealmRoomKind;
    categoryId: string | null;
  }) => Promise<void>;
  onCreateCategory: (name: string) => Promise<void>;
  onRenameCategory: (id: string, name: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onUpdateRoom: (
    id: string,
    patch: { name?: string; topic?: string | null; categoryId?: string | null },
  ) => Promise<void>;
  onDeleteRoom: (id: string) => Promise<void>;
  onMoveRoom: (id: string, direction: -1 | 1) => Promise<void>;
  onToggleLock: (room: RealmRoom, locked: boolean) => Promise<void>;
};

/**
 * The Channels page: create, group, reorder, rename and remove channels.
 *
 * It replaces the old "Manage channels" dialog, which mixed a permissions
 * toggle, a link to the settings page and a bare create form in one scroll. This
 * is a page of its own, like a phone app's channel settings: the create form
 * opens in place, every channel is a card with its kind and topic, the arrows
 * move it, and the chevron opens rename / topic / heading / lock / delete.
 *
 * Headings are real (owner-made) categories; a channel with none stays under its
 * kind's built-in group in the channel list.
 */
export function RealmChannelsManager({
  open,
  onOpenChange,
  realmName,
  realmIconUrl,
  realmAccent,
  roleLabel,
  rooms,
  categories,
  canModerate,
  loading = false,
  onCreateRoom,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onUpdateRoom,
  onDeleteRoom,
  onMoveRoom,
  onToggleLock,
}: RealmChannelsManagerProps) {
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<RealmRoomKind>("text");
  const [newCategoryId, setNewCategoryId] = useState<string>("");
  const [creating, setCreating] = useState(false);

  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, string>>({});
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);

  const [expandedRoomId, setExpandedRoomId] = useState<string | null>(null);
  const [roomDraft, setRoomDraft] = useState({ name: "", topic: "", categoryId: "" });
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Reordering while the server reply is in flight would swap two rooms twice.
  const [moving, setMoving] = useState(false);
  // The chat panel is a transformed layer: a `fixed inset-0` page inside it
  // gets trapped and can sit under the channel list. Portal the page out.
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  // Closing the page should land back on the list, not on a half-filled form.
  useEffect(() => {
    if (open) return;
    setCreatingOpen(false);
    setCategoryFormOpen(false);
    setExpandedRoomId(null);
    setConfirmDeleteId(null);
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const orderedRooms = useMemo(
    () =>
      [...rooms].sort((a, b) =>
        a.position === b.position ? a.name.localeCompare(b.name) : a.position - b.position,
      ),
    [rooms],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const room of rooms) {
      if (!room.category_id) continue;
      counts.set(room.category_id, (counts.get(room.category_id) ?? 0) + 1);
    }
    return counts;
  }, [rooms]);

  const accent = realmAccent || "var(--accent)";
  const initial = (realmName || "?").charAt(0).toUpperCase();

  const createRoom = async () => {
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    try {
      await onCreateRoom({ name, kind: newKind, categoryId: newCategoryId || null });
      setNewName("");
      setCreatingOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const createCategory = async () => {
    const name = newCategoryName.trim();
    if (!name || savingCategory) return;
    setSavingCategory(true);
    try {
      await onCreateCategory(name);
      setNewCategoryName("");
      setCategoryFormOpen(false);
    } finally {
      setSavingCategory(false);
    }
  };

  const expandRoom = (room: RealmRoom) => {
    if (expandedRoomId === room.id) {
      setExpandedRoomId(null);
      return;
    }
    setExpandedRoomId(room.id);
    setConfirmDeleteId(null);
    setRoomDraft({
      name: room.name,
      topic: room.topic ?? "",
      categoryId: room.category_id ?? "",
    });
  };

  const saveRoom = async (room: RealmRoom) => {
    if (busyRoomId) return;
    setBusyRoomId(room.id);
    try {
      await onUpdateRoom(room.id, {
        name: roomDraft.name,
        topic: roomDraft.topic,
        categoryId: roomDraft.categoryId || null,
      });
      setExpandedRoomId(null);
    } finally {
      setBusyRoomId(null);
    }
  };

  const removeRoom = async (room: RealmRoom) => {
    if (confirmDeleteId !== room.id) {
      setConfirmDeleteId(room.id);
      return;
    }
    setBusyRoomId(room.id);
    try {
      await onDeleteRoom(room.id);
      setExpandedRoomId(null);
      setConfirmDeleteId(null);
    } finally {
      setBusyRoomId(null);
    }
  };

  const moveRoom = async (room: RealmRoom, direction: -1 | 1) => {
    if (moving) return;
    setMoving(true);
    try {
      await onMoveRoom(room.id, direction);
    } finally {
      setMoving(false);
    }
  };

  const page = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${realmName} channels management`}
      aria-hidden={!open}
      className={cn(
        "realm-channels-manager realm-fullpage fixed inset-0 z-[90] flex h-[100dvh] w-full flex-col bg-background",
        open ? "pointer-events-auto translate-y-0" : "pointer-events-none translate-y-full",
      )}
    >
      <div
        className="flex shrink-0 items-center gap-2 border-b border-divider px-2 pb-2.5"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)" }}
      >
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Back to the realm"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/85 transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span
          className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl text-[16px] font-bold text-foreground ring-1 ring-border"
          style={{ background: accent }}
        >
          {realmIconUrl ? (
            <img src={realmIconUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[17px] font-bold leading-tight">Channels</h1>
          <p className="truncate text-[11.5px] text-muted-foreground">{realmName}</p>
        </div>
        {canModerate ? (
          <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.04em] text-primary">
            {roleLabel}
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-4 [touch-action:pan-y]">
        <h2 className="px-1 font-display text-[22px] font-bold tracking-[-0.01em]">Channels</h2>
        <p className="mt-1 px-1 text-[12.5px] leading-relaxed text-muted-foreground">
          Create, rename, reorder or delete a channel, and group channels under your own headings.
        </p>

        {!canModerate ? (
          <p className="mt-4 rounded-2xl border border-divider bg-foreground/[0.03] px-3 py-3 text-[12.5px] text-muted-foreground">
            Only the owner and moderators can change this server&apos;s channels. You can still browse
            them below.
          </p>
        ) : null}

        {canModerate && (
          <>
            {/* Create a channel */}
            <section className="mt-4 overflow-hidden rounded-[18px] border border-divider bg-foreground/[0.025]">
              <button
                type="button"
                aria-expanded={creatingOpen}
                onClick={() => setCreatingOpen((current) => !current)}
                className="flex w-full items-center gap-3 px-3 py-3.5 text-left"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-primary/15 text-primary">
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">
                    Create a channel
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                    Text, voice, forum or announcements
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                    creatingOpen && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>

              {creatingOpen && (
                <div className="space-y-3 border-t border-divider px-3 pb-3 pt-3">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                      Channel name
                    </span>
                    <input
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                      maxLength={40}
                      placeholder="new-channel"
                      autoFocus
                      className="h-11 w-full rounded-xl border border-divider bg-foreground/[0.04] px-3 text-[14px] outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/50"
                    />
                  </label>

                  <div>
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                      Type
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {CREATE_KINDS.map((kind) => {
                        const Icon = KIND_META[kind].icon;
                        const selected = newKind === kind;
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => setNewKind(kind)}
                            aria-pressed={selected}
                            className={cn(
                              "flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border text-[10.5px] font-semibold transition-colors",
                              selected
                                ? "border-primary/60 bg-primary/15 text-primary"
                                : "border-divider bg-foreground/[0.03] text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {KIND_META[kind].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                      Category
                    </span>
                    <select
                      value={newCategoryId}
                      onChange={(event) => setNewCategoryId(event.target.value)}
                      className="h-11 w-full appearance-none rounded-xl border border-divider bg-foreground/[0.04] px-3 text-[14px] text-foreground outline-none focus:border-primary/50"
                    >
                      <option value="">No category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() => void createRoom()}
                    disabled={!newName.trim() || creating}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[13.5px] font-bold text-primary-foreground transition-transform active:scale-[0.99] disabled:opacity-40"
                  >
                    {creating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Creating…
                      </>
                    ) : (
                      "Create channel"
                    )}
                  </button>
                </div>
              )}
            </section>

            {/* Custom headings */}
            <section className="mt-3 overflow-hidden rounded-[18px] border border-divider bg-foreground/[0.025]">
              <button
                type="button"
                aria-expanded={categoryFormOpen}
                onClick={() => setCategoryFormOpen((current) => !current)}
                className="flex w-full items-center gap-3 px-3 py-3.5 text-left"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-foreground/[0.06] text-foreground/85">
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">
                    Create a category
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                    {categories.length > 0
                      ? `${categories.length} ${categories.length === 1 ? "category" : "categories"} · drag channels under it`
                      : "Group channels under your own heading"}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                    categoryFormOpen && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>

              {categoryFormOpen && (
                <div className="flex items-center gap-2 border-t border-divider px-3 pb-3 pt-3">
                  <input
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    maxLength={40}
                    placeholder="Category name"
                    autoFocus
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void createCategory();
                    }}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-divider bg-foreground/[0.04] px-3 text-[14px] outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
                  />
                  <button
                    type="button"
                    onClick={() => void createCategory()}
                    disabled={!newCategoryName.trim() || savingCategory}
                    className="h-11 shrink-0 rounded-xl bg-primary px-4 text-[13px] font-bold text-primary-foreground transition-transform active:scale-95 disabled:opacity-40"
                  >
                    {savingCategory ? "Saving…" : "Create"}
                  </button>
                </div>
              )}
            </section>

            {categories.length > 0 && (
              <div className="mt-3 space-y-2">
                <h3 className="px-1 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                  Your categories
                </h3>
                {categories.map((category) => (
                  <div
                    key={category.id}
                    className="flex min-h-14 items-center gap-2 rounded-[16px] border border-divider bg-foreground/[0.025] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <input
                        value={categoryDrafts[category.id] ?? category.name}
                        onChange={(event) =>
                          setCategoryDrafts((current) => ({
                            ...current,
                            [category.id]: event.target.value,
                          }))
                        }
                        onBlur={() => {
                          const next = (categoryDrafts[category.id] ?? category.name).trim();
                          if (!next || next === category.name) return;
                          void onRenameCategory(category.id, next).then(() =>
                            setCategoryDrafts((current) => {
                              const copy = { ...current };
                              delete copy[category.id];
                              return copy;
                            }),
                          );
                        }}
                        maxLength={40}
                        aria-label={`Rename category ${category.name}`}
                        className="h-8 w-full rounded-lg bg-transparent text-[14px] font-semibold outline-none focus:bg-foreground/[0.05] focus:px-2"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        {categoryCounts.get(category.id) ?? 0}{" "}
                        {(categoryCounts.get(category.id) ?? 0) === 1 ? "channel" : "channels"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setDeletingCategoryId(category.id);
                        try {
                          await onDeleteCategory(category.id);
                        } finally {
                          setDeletingCategoryId(null);
                        }
                      }}
                      disabled={deletingCategoryId === category.id}
                      aria-label={`Delete category ${category.name}`}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-destructive disabled:opacity-40"
                    >
                      {deletingCategoryId === category.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                ))}
                <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
                  Deleting a category keeps its channels — they move back under their type.
                </p>
              </div>
            )}
          </>
        )}

        {/* Every channel — read-only for everyone else */}
        <div className="mt-4 space-y-2">
              <h3 className="px-1 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                All channels · {orderedRooms.length}
              </h3>

              {loading && orderedRooms.length === 0 && (
                <div className="space-y-2" aria-hidden="true">
                  {Array.from({ length: 4 }, (_, index) => (
                    <div
                      key={index}
                      className="h-16 animate-pulse rounded-[16px] bg-foreground/[0.04]"
                    />
                  ))}
                </div>
              )}

              {orderedRooms.map((room, index) => {
                const meta = KIND_META[room.kind] ?? KIND_META.text;
                const RoomIcon = meta.icon;
                const expanded = expandedRoomId === room.id;
                const category = categories.find((entry) => entry.id === room.category_id);

                return (
                  <div
                    key={room.id}
                    className={cn(
                      "overflow-hidden rounded-[16px] border bg-foreground/[0.025] transition-colors",
                      expanded ? "border-primary/35" : "border-divider",
                    )}
                  >
                    <div className="flex items-center gap-1.5 px-2 py-2">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-foreground/[0.06] text-foreground/85">
                        <RoomIcon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-[14.5px] font-semibold">{room.name}</p>
                          {room.is_default && (
                            <span className="shrink-0 rounded-md bg-foreground/[0.08] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                          {meta.label} · {category ? category.name : room.topic || "No topic"}
                        </p>
                      </div>

                      {canModerate && (
                      <>
                      <div className="flex shrink-0 flex-col">
                        <button
                          type="button"
                          onClick={() => void moveRoom(room, -1)}
                          disabled={index === 0 || moving}
                          aria-label={`Move ${room.name} up`}
                          className="grid h-6 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground disabled:opacity-25"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void moveRoom(room, 1)}
                          disabled={index === orderedRooms.length - 1 || moving}
                          aria-label={`Move ${room.name} down`}
                          className="grid h-6 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground disabled:opacity-25"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => expandRoom(room)}
                        aria-expanded={expanded}
                        aria-label={`Edit ${room.name}`}
                        className="grid h-9 w-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <ChevronDown
                          className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")}
                          aria-hidden="true"
                        />
                      </button>
                      </>
                      )}
                    </div>

                    {canModerate && expanded && (
                      <div className="space-y-2.5 border-t border-divider px-3 pb-3 pt-3">
                        <label className="block">
                          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                            Name
                          </span>
                          <input
                            value={roomDraft.name}
                            onChange={(event) =>
                              setRoomDraft((current) => ({ ...current, name: event.target.value }))
                            }
                            maxLength={40}
                            className="h-10 w-full rounded-xl border border-divider bg-foreground/[0.04] px-3 text-[13.5px] outline-none focus:border-primary/50"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                            Topic
                          </span>
                          <input
                            value={roomDraft.topic}
                            onChange={(event) =>
                              setRoomDraft((current) => ({ ...current, topic: event.target.value }))
                            }
                            maxLength={160}
                            placeholder="What is this channel about?"
                            className="h-10 w-full rounded-xl border border-divider bg-foreground/[0.04] px-3 text-[13.5px] outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                            Category
                          </span>
                          <select
                            value={roomDraft.categoryId}
                            onChange={(event) =>
                              setRoomDraft((current) => ({
                                ...current,
                                categoryId: event.target.value,
                              }))
                            }
                            className="h-10 w-full appearance-none rounded-xl border border-divider bg-foreground/[0.04] px-3 text-[13.5px] text-foreground outline-none focus:border-primary/50"
                          >
                            <option value="">No category</option>
                            {categories.map((entry) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <div className="flex items-center justify-between gap-3 rounded-xl bg-foreground/[0.03] px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold">Mods only</p>
                            <p className="text-[10.5px] text-muted-foreground">
                              Everyone can read, only mods can post or join
                            </p>
                          </div>
                          <Switch
                            checked={room.mods_only}
                            disabled={busyRoomId === room.id}
                            aria-label={`Mods only for ${room.name}`}
                            onCheckedChange={(checked) => void onToggleLock(room, checked)}
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void saveRoom(room)}
                            disabled={!roomDraft.name.trim() || busyRoomId === room.id}
                            className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-[13px] font-bold text-primary-foreground transition-transform active:scale-[0.99] disabled:opacity-40"
                          >
                            {busyRoomId === room.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              "Save changes"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeRoom(room)}
                            disabled={room.is_default || busyRoomId === room.id}
                            className={cn(
                              "flex min-h-10 shrink-0 items-center justify-center rounded-xl px-3 text-[12.5px] font-semibold transition-colors disabled:opacity-35",
                              confirmDeleteId === room.id
                                ? "bg-destructive text-destructive-foreground"
                                : "bg-foreground/[0.06] text-foreground/80 hover:bg-destructive/20 hover:text-destructive",
                            )}
                          >
                            {room.is_default
                              ? "Can't delete"
                              : confirmDeleteId === room.id
                                ? "Tap again"
                                : "Delete"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {!loading && orderedRooms.length === 0 && (
                <p className="rounded-[16px] border border-divider bg-foreground/[0.02] px-3 py-6 text-center text-[12.5px] text-muted-foreground">
                  No channels yet.
                </p>
              )}
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(page, portalTarget) : page;
}
