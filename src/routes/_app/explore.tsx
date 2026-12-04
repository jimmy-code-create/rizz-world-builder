import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Hash, X, ChevronRight, Heart } from "lucide-react";
import { UserAvatar, InteractiveAvatar } from "@/components/ui/avatar";
import { ProfilePreviewTrigger } from "@/components/ProfilePreview";
import { supabase } from "@/integrations/supabase/client";
import { fetchTrendingTags } from "@/lib/hashtags";
import { formatNumber } from "@/lib/formatters";
import { formatRelativeTime } from "@/lib/i18n";

const RECENT_KEY = "rizz:recent-search";
function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}
function pushRecent(s: string) {
  const list = [s, ...loadRecent().filter((x) => x !== s)].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

type SearchMode = "people" | "posts" | "tags";

const MODES: Array<{ key: SearchMode; label: string }> = [
  { key: "people", label: "People" },
  { key: "posts", label: "Posts" },
  { key: "tags", label: "Tags" },
];

type PeopleRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  paw_balance: number | null;
};

type PostRow = {
  id: string;
  caption: string | null;
  media_url: string | null;
  media_type: string | null;
  like_count: number | null;
  created_at: string;
  author: { username: string; display_name: string | null; avatar_url: string | null } | null;
};

export const Route = createFileRoute("/_app/explore")({
  head: () => ({ meta: [{ title: "Search · RIZZ" }] }),
  component: ExplorePage,
});

function ExplorePage() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<SearchMode>("people");
  const [recent, setRecent] = useState<string[]>(() =>
    typeof window === "undefined" ? [] : loadRecent(),
  );

  useEffect(() => {
    if (!q.trim()) return;
    const id = window.setTimeout(() => {
      pushRecent(q.trim());
      setRecent(loadRecent());
    }, 800);
    return () => window.clearTimeout(id);
  }, [q]);

  const term = q.trim();

  const people = useQuery({
    queryKey: ["search-people", mode, term],
    enabled: mode === "people",
    queryFn: async () => {
      const query = supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, bio, paw_balance")
        .order("paw_balance", { ascending: false })
        .not("username", "is", null)
        .limit(30);
      if (term) query.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);
      const { data, error } = await query;
      if (error) throw error;
      return ((data ?? []) as PeopleRow[]).filter((profile) => profile.username !== null);
    },
  });

  const posts = useQuery({
    queryKey: ["search-posts", mode, term],
    enabled: mode === "posts",
    queryFn: async () => {
      const query = supabase
        .from("posts")
        .select(
          "id, caption, media_url, media_type, like_count, created_at, author:profiles!posts_author_id_fkey(username, display_name, avatar_url)",
        )
        .order("created_at", { ascending: false })
        .limit(30);
      if (term) query.ilike("caption", `%${term}%`);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as PostRow[];
    },
  });

  const tags = useQuery({
    queryKey: ["trending-tags"],
    queryFn: () => fetchTrendingTags(24),
  });

  const visibleTags = (tags.data ?? []).filter(
    (entry) => !term || entry.tag.toLowerCase().includes(term.replace(/^#/, "").toLowerCase()),
  );

  return (
    <div className="mx-auto w-full max-w-2xl">
      <h1 className="mb-3 font-display text-2xl font-bold tracking-tight text-foreground">
        Search
      </h1>

      {/* One field, no tags, no shortcuts: type here and the kind chips below
          say where the search runs. */}
      <div className="flex h-12 items-center gap-2.5 rounded-full bg-surface-2 px-4">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search"
          aria-label="Search people, posts and tags"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        {q ? (
          <button
            type="button"
            onClick={() => setQ("")}
            aria-label="Clear search"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div role="tablist" aria-label="Search in" className="mt-3 flex gap-2">
        {MODES.map((item) => {
          const active = mode === item.key;
          return (
            <button
              key={item.key}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setMode(item.key)}
              className={`h-9 rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface-2 text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {recent.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {recent.slice(0, 4).map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => setQ(entry)}
              className="max-w-[46%] truncate rounded-full bg-surface-2 px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {entry}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(RECENT_KEY);
              setRecent([]);
            }}
            className="px-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        </div>
      ) : null}

      <div className="mt-3">
        {mode === "people" ? (
          <PeopleResults
            loading={people.isLoading}
            rows={people.data ?? []}
            empty={!people.isLoading && (people.data ?? []).length === 0}
          />
        ) : null}

        {mode === "posts" ? (
          <PostResults
            loading={posts.isLoading}
            rows={posts.data ?? []}
            empty={!posts.isLoading && (posts.data ?? []).length === 0}
          />
        ) : null}

        {mode === "tags" ? (
          <TagResults
            loading={tags.isLoading}
            rows={visibleTags}
            empty={!tags.isLoading && visibleTags.length === 0}
          />
        ) : null}
      </div>
    </div>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 border-b border-divider py-3">
      <div className="h-12 w-12 animate-pulse rounded-full bg-surface-2" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-28 animate-pulse rounded bg-surface-2" />
        <div className="h-3 w-20 animate-pulse rounded bg-surface-2" />
      </div>
    </div>
  );
}

function EmptyRow({ label }: { label: string }) {
  return (
    <p className="py-10 text-center text-sm text-muted-foreground">{label}</p>
  );
}

function PeopleResults({
  rows,
  loading,
  empty,
}: {
  rows: PeopleRow[];
  loading: boolean;
  empty: boolean;
}) {
  if (loading) {
    return (
      <div>
        {[0, 1, 2, 3].map((i) => (
          <RowSkeleton key={i} />
        ))}
      </div>
    );
  }
  if (empty) return <EmptyRow label="No one matches that search." />;

  return (
    <ul>
      {rows.map((person) => {
        const name = person.display_name || person.username || "";
        return (
          <li key={person.id} className="border-b border-divider last:border-0">
            <ProfilePreviewTrigger
              username={person.username ?? ""}
              className="flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left"
            >
              <InteractiveAvatar
                src={person.avatar_url}
                fallback={name}
                size="lg"
                userId={person.id}
                username={person.username ?? undefined}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-foreground">
                  {name}
                </span>
                <span className="block truncate text-[13px] text-muted-foreground">
                  @{person.username}
                  {person.bio ? ` · ${person.bio}` : ""}
                </span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">
                  {formatNumber(Number(person.paw_balance ?? 0))} Paws
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </ProfilePreviewTrigger>
          </li>
        );
      })}
    </ul>
  );
}

function PostResults({
  rows,
  loading,
  empty,
}: {
  rows: PostRow[];
  loading: boolean;
  empty: boolean;
}) {
  if (loading) {
    return (
      <div>
        {[0, 1, 2, 3].map((i) => (
          <RowSkeleton key={i} />
        ))}
      </div>
    );
  }
  if (empty) return <EmptyRow label="No posts match that search." />;

  return (
    <ul>
      {rows.map((post) => (
        <li key={post.id} className="border-b border-divider last:border-0">
          <Link
            to="/p/$postId"
            params={{ postId: post.id }}
            className="flex min-h-[64px] w-full items-center gap-3 py-2.5"
          >
            <UserAvatar
              src={post.author?.avatar_url}
              fallback={post.author?.display_name || post.author?.username || "?"}
              size="lg"
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-1.5">
                <span className="truncate text-[13px] font-semibold text-foreground">
                  @{post.author?.username ?? "someone"}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatRelativeTime(post.created_at)}
                </span>
              </span>
              <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-foreground">
                {post.caption || "Photo post"}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Heart className="h-3 w-3" aria-hidden /> {formatNumber(post.like_count ?? 0)}
              </span>
            </span>
            {post.media_url && post.media_type !== "video" ? (
              <img
                src={post.media_url}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-14 w-14 shrink-0 rounded-lg bg-surface-2 object-cover"
              />
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TagResults({
  rows,
  loading,
  empty,
}: {
  rows: Array<{ tag: string; post_count: number }>;
  loading: boolean;
  empty: boolean;
}) {
  if (loading) {
    return (
      <div>
        {[0, 1, 2, 3].map((i) => (
          <RowSkeleton key={i} />
        ))}
      </div>
    );
  }
  if (empty) return <EmptyRow label="No tags match that search." />;

  return (
    <ul>
      {rows.map((entry) => (
        <li key={entry.tag} className="border-b border-divider last:border-0">
          <Link
            to="/tag/$tag"
            params={{ tag: entry.tag }}
            className="flex min-h-[56px] w-full items-center gap-3 py-2.5"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2 text-muted-foreground">
              <Hash className="h-4.5 w-4.5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-foreground">
                #{entry.tag}
              </span>
              <span className="block text-[12px] text-muted-foreground">
                {formatNumber(entry.post_count)} {entry.post_count === 1 ? "post" : "posts"}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
