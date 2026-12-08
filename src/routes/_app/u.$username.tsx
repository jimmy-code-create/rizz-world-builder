import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ChangeEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatNumber } from "@/lib/formatters";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";
import { Button } from "@/components/ui/button";
import { fetchUserPosts, type FeedPost } from "@/lib/posts";
import { fetchUserBadges } from "@/lib/badges";
import { BadgeLine } from "@/components/profile/BadgeInfoPopover";
import { profileBadgeLineup } from "@/lib/badges";
import { usePurify, withPurifyBadge } from "@/lib/purify";
import { openPurifyPaywall } from "@/lib/purify-paywall";
import { canonBadges, distinctBadges } from "@/lib/badge-set";
import {
  Film,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Share2,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { FollowListDialog } from "@/components/social/FollowListDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { blockUser, isBlocked, unblockUser } from "@/lib/social";
import { useKnockMood } from "@/lib/knock";
import { KnockButton } from "@/components/knock/KnockControls";
import { getBanner } from "@/lib/banner";
import { fetchMyBookmarks } from "@/lib/bookmarks";
import { cn } from "@/lib/utils";
import { openStatusComposer } from "@/lib/status-composer";
import { useUserStatus } from "@/lib/user-status";
import { UserStatusPill } from "@/components/status/UserStatusPill";

export const Route = createFileRoute("/_app/u/$username")({
  head: ({ params }) => ({ meta: [{ title: `@${params.username} · RIZZ` }] }),
  component: ProfilePage,
});

type ProfileTab = "posts" | "reels" | "saved";
type GridPost = Pick<FeedPost, "id" | "media_url" | "media_type" | "caption">;

function ProfilePage() {
  const { username } = Route.useParams();
  const { user, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const purify = usePurify();
  const bannerInput = useRef<HTMLInputElement | null>(null);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [listOpen, setListOpen] = useState<null | "followers" | "following">(null);
  const [tab, setTab] = useState<ProfileTab>("posts");
  const [bannerUploading, setBannerUploading] = useState(false);

  const profileQ = useQuery({
    queryKey: ["profile", username],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("username", username)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data;
    },
  });

  const profile = profileQ.data;
  const isMe = Boolean(profile && user?.id === profile.id);
  const userStatus = useUserStatus(profile?.id);
  const blockStatusKey = ["block-status", user?.id, profile?.id];
  const blockStatus = useQuery({
    queryKey: blockStatusKey,
    queryFn: () => isBlocked(user!.id, profile!.id),
    enabled: !!user && !!profile && !isMe,
  });

  useQuery({
    queryKey: ["follow-counts", profile?.id, user?.id],
    enabled: !!profile,
    queryFn: async () => {
      const [{ count: fol }, { count: ing }] = await Promise.all([
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("following_id", profile!.id),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", profile!.id),
      ]);
      setFollowerCount(fol ?? 0);
      setFollowingCount(ing ?? 0);
      if (user && !isMe) {
        const { data } = await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", user.id)
          .eq("following_id", profile!.id)
          .maybeSingle();
        setIsFollowing(!!data);
      }
      return true;
    },
  });

  const posts = useQuery({
    queryKey: ["user-posts", profile?.id],
    queryFn: () => fetchUserPosts(profile!.id),
    enabled: !!profile,
  });

  const badges = useQuery({
    queryKey: ["badges", profile?.id],
    queryFn: () => fetchUserBadges(profile!.id),
    enabled: !!profile,
  });

  const reelsQ = useQuery({
    queryKey: ["user-reels", profile?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("posts")
        .select("*")
        .eq("author_id", profile!.id)
        .eq("media_type", "video")
        .order("created_at", { ascending: false });
      return (data ?? []) as unknown as GridPost[];
    },
    enabled: !!profile,
  });

  const savedQ = useQuery({
    queryKey: ["my-saved", user?.id],
    queryFn: () => fetchMyBookmarks(user!.id),
    enabled: !!user && isMe,
  });

  const knockMood = useKnockMood(isMe ? null : profile?.id);

  const shareProfile = async () => {
    const profileUsername = profile!.username ?? username;
    const url = `${window.location.origin}/u/${profileUsername}`;
    const shareData = {
      title: `@${profileUsername} on RIZZ`,
      text: profile!.bio || `Check out @${profileUsername} on RIZZ`,
      url,
    };
    try {
      if (navigator.share) await navigator.share(shareData);
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Profile link copied");
      }
    } catch {
      /* The share sheet was dismissed — nothing to report. */
    }
  };

  const uploadBanner = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !user || !profile) return;
    if (!purify.allowed) {
      openPurifyPaywall("Banner photos");
      return;
    }
    setBannerUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `${user.id}/banner-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const { error } = await supabase
        .from("profiles")
        .update({ banner_url: data.publicUrl, banner_mode: "image" })
        .eq("id", user.id);
      if (error) throw error;
      await Promise.all([qc.invalidateQueries({ queryKey: ["profile", username] }), refreshProfile()]);
      toast.success("Banner updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update the banner.");
    } finally {
      setBannerUploading(false);
    }
  };

  const followMut = useMutation({
    mutationFn: async () => {
      if (!user || !profile) return;
      if (isFollowing) {
        await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", profile.id);
        setFollowerCount((c) => Math.max(0, c - 1));
        setIsFollowing(false);
      } else {
        await supabase.from("follows").insert({ follower_id: user.id, following_id: profile.id });
        setFollowerCount((c) => c + 1);
        setIsFollowing(true);
      }
    },
    onError: (error: Error) => toast.error(error.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile", username] }),
  });

  const blockMut = useMutation({
    mutationFn: async (nextBlocked: boolean) => {
      if (!user || !profile) throw new Error("Sign in to manage blocked accounts.");
      if (nextBlocked) await blockUser(user.id, profile.id);
      else await unblockUser(user.id, profile.id);
      return nextBlocked;
    },
    onMutate: async (nextBlocked) => {
      await qc.cancelQueries({ queryKey: blockStatusKey });
      const previous = qc.getQueryData<boolean>(blockStatusKey);
      qc.setQueryData(blockStatusKey, nextBlocked);
      return { previous };
    },
    onError: (error: Error, _nextBlocked, context) => {
      if (context?.previous !== undefined) qc.setQueryData(blockStatusKey, context.previous);
      toast.error(error.message || "Couldn't update this block");
    },
    onSuccess: (blocked) => toast.success(blocked ? "User blocked" : "User unblocked"),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: blockStatusKey });
    },
  });

  if (profileQ.isLoading) {
    return <div className="h-64 animate-pulse rounded-3xl glass" />;
  }
  if (profileQ.isError) {
    return (
      <div className="py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Profile couldn’t load</h1>
        <p className="mt-2 text-sm text-muted-foreground">Check your connection and try again.</p>
        <Button
          variant="outline"
          className="mt-5 glass border-divider"
          onClick={() => profileQ.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Profile not found</h1>
        <p className="mt-2 text-muted-foreground">@{username} doesn't exist on RIZZ.</p>
      </div>
    );
  }

  const pageBanner = getBanner({
    banner_url: profile.banner_url,
    banner_mode: profile.banner_mode,
    banner_gradient: profile.banner_gradient,
    updated_at: profile.updated_at,
  });
  const profileUsername = profile.username ?? username;
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
  const joinedYear = new Date(profile.created_at).getFullYear();
  const wornSlug = profile.featured_badge ?? null;
  const nameBadges = profileBadgeLineup(
    withPurifyBadge(distinctBadges(canonBadges(badges.data ?? [])), purify.active),
  );
  const highlights = (reelsQ.data ?? []).slice(0, 8);
  const tabs: Array<{ id: ProfileTab; label: string }> = [
    { id: "posts", label: "Posts" },
    { id: "reels", label: "Reels" },
    ...(isMe ? [{ id: "saved" as const, label: "Saved" }] : []),
  ];
  const gridPosts: GridPost[] =
    tab === "saved" ? (savedQ.data ?? []) : tab === "reels" ? (reelsQ.data ?? []) : (posts.data ?? []);
  const activeQuery = tab === "saved" ? savedQ : tab === "reels" ? reelsQ : posts;

  return (
    <div className="-mx-3 -mt-3 -mb-3 min-h-[70vh] flex-1 basis-auto shrink-0 sm:-mx-4 md:-mt-4 md:-mb-4 lg:-mx-6">
      {/* ── Banner: 112px, full bleed, one lime hairline. ─────────────────── */}
      <div className="relative">
        <button
          type="button"
          disabled={!isMe || bannerUploading}
          aria-label={isMe ? "Change banner" : undefined}
          onClick={() => bannerInput.current?.click()}
          className={cn(
            "relative block h-28 w-full overflow-hidden border-b border-primary/70 bg-surface-2 text-left",
            isMe && "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
          )}
          style={
            pageBanner.imageUrl
              ? {
                  backgroundImage: `url("${pageBanner.imageUrl.replace(/"/g, '\\"')}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : undefined
          }
        >
          <span className="absolute bottom-2 left-3 rounded-full border border-primary/50 bg-overlay/55 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-foreground backdrop-blur-sm">
            OG · {joinedYear}
          </span>
          {isMe ? (
            <span className="absolute bottom-2 right-3 inline-flex max-w-[60%] items-center gap-1 truncate rounded-full bg-overlay/45 px-2 py-0.5 text-[10px] font-semibold text-foreground/80 backdrop-blur-sm">
              <ImagePlus className="h-3 w-3 shrink-0" aria-hidden="true" />
              {bannerUploading ? "Uploading…" : pageBanner.imageUrl ? "Tap to change" : "Add banner"}
            </span>
          ) : null}
        </button>
        <input
          ref={bannerInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => void uploadBanner(event)}
        />
      </div>

      {/* ── Avatar, cut into the banner edge with a background ring. ─────── */}
      <div className="relative z-10 -mt-[58px] flex justify-center">
        <div className="relative">
          <Link
            to={isMe ? "/settings/profile" : "/u/$username"}
            params={{ username: profileUsername }}
            aria-label={isMe ? "Change profile photo" : `@${profileUsername}`}
            className="block h-[116px] w-[116px] overflow-hidden rounded-full bg-surface-2 ring-[3px] ring-background"
          >
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt=""
                className="h-full w-full object-cover"
                loading="eager"
                decoding="async"
              />
            ) : (
              <span className="grid h-full w-full place-items-center text-[34px] font-extrabold text-muted-foreground">
                {(profile.display_name || profileUsername).charAt(0).toUpperCase()}
              </span>
            )}
          </Link>
          {isMe ? (
            <Link
              to="/settings/profile"
              aria-label="Edit avatar"
              className="absolute bottom-0.5 right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* ── Identity ─────────────────────────────────────────────────────── */}
      <div className="px-4 pt-3 text-center">
        <h1 className="text-[29px] font-extrabold leading-none tracking-[-0.03em] text-foreground">
          {profile.display_name || profileUsername}
        </h1>
        <p className="mt-1.5 text-[12.5px] text-muted-foreground">
          @{profileUsername} · joined {joined}
        </p>
        {profile.bio ? (
          <p className="mx-auto mt-2 line-clamp-2 max-w-[34ch] text-[13px] leading-snug text-muted-foreground">
            {profile.bio}
          </p>
        ) : null}

        <div className="mt-3 flex justify-center">
          <UserStatusPill
            status={userStatus}
            onActivate={isMe ? openStatusComposer : undefined}
            emptyLabel={isMe ? "Set a status" : undefined}
            className="max-w-full"
          />
        </div>

        {nameBadges.length > 0 ? (
          <div className="mt-3 flex justify-center">
            <BadgeLine badges={nameBadges} wornSlug={wornSlug} />
          </div>
        ) : null}
      </div>

      {/* ── Stats: hairline cells, no box. ──────────────────────────────── */}
      <div className="mt-4 grid grid-cols-3 divide-x divide-divider border-y border-divider">
        <StatCell
          label="Posts"
          value={formatNumber(posts.data?.length ?? 0)}
          onClick={() => {
            setTab("posts");
            document.getElementById("profile-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
        <StatCell label="Followers" value={formatNumber(followerCount)} onClick={() => setListOpen("followers")} />
        <StatCell label="Following" value={formatNumber(followingCount)} onClick={() => setListOpen("following")} />
      </div>

      {/* ── Actions ─────────────────────────────────────────────────────── */}
      <div className="mt-4 flex flex-wrap items-center gap-2 px-4">
        {isMe ? (
          <>
            <Link to="/settings/profile" className="min-w-0 flex-1">
              <Button className="h-10 w-full rounded-full border-0 bg-primary text-[13px] font-bold text-primary-foreground hover:bg-primary/90">
                Edit profile
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => void shareProfile()}
              className="h-10 gap-1.5 rounded-full border-divider px-4 text-[13px] font-bold text-foreground hover:bg-surface-2"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              Share
            </Button>
          </>
        ) : user ? (
          <>
            {!blockStatus.data ? (
              <Button
                onClick={() => nav({ to: "/dm/$userId", params: { userId: profile.id } })}
                className="h-10 min-w-0 flex-1 rounded-full border-0 bg-primary text-[13px] font-bold text-primary-foreground hover:bg-primary/90"
              >
                <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Message
              </Button>
            ) : null}
            <Button
              variant="outline"
              onClick={() => followMut.mutate()}
              disabled={followMut.isPending}
              className={cn(
                "h-10 rounded-full border-divider px-4 text-[13px] font-bold",
                isFollowing
                  ? "bg-surface-2 text-foreground hover:bg-surface-3"
                  : "bg-transparent text-foreground hover:bg-surface-2",
              )}
            >
              {isFollowing ? "Following" : "Follow"}
            </Button>
            {!blockStatus.data && profile.id !== RIZZ_OFFICIAL_ID ? (
              <KnockButton
                to={profile.id}
                username={profile.username ?? ""}
                displayName={profile.display_name}
                mood={knockMood}
                variant="button"
                label="Request"
                className="h-10 shrink-0 gap-1.5 rounded-full border-divider px-3 text-[12.5px] font-bold text-foreground hover:bg-surface-2"
              />
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="More profile options"
                  className="h-10 w-10 rounded-full border-divider bg-transparent hover:bg-surface-2"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => void shareProfile()}>
                  <Share2 className="mr-2 h-4 w-4" /> Share profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => blockMut.mutate(!blockStatus.data)}
                  className={blockStatus.data ? "text-primary" : "text-destructive"}
                >
                  {blockStatus.data ? "Unblock" : "Block"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <Button
            variant="outline"
            onClick={() => void shareProfile()}
            className="h-10 flex-1 gap-1.5 rounded-full border-divider text-[13px] font-bold text-foreground hover:bg-surface-2"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share
          </Button>
        )}
      </div>

      {/* ── Highlights: 64px circles, words under. ──────────────────────── */}
      {highlights.length > 0 ? (
        <div className="mt-5 flex gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {highlights.map((reel, index) => (
            <Link
              key={reel.id}
              to="/reels"
              className="flex w-16 shrink-0 flex-col items-center gap-1.5"
            >
              <span className="h-16 w-16 overflow-hidden rounded-full border border-divider bg-surface-2">
                {reel.media_type === "video" && reel.media_url ? (
                  <video
                    src={reel.media_url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : reel.media_url ? (
                  <img src={reel.media_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-muted-foreground">
                    <Film className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-[10px] font-medium text-muted-foreground">
                {reel.caption?.trim().split(/\s+/).slice(0, 2).join(" ") || `Reel ${index + 1}`}
              </span>
            </Link>
          ))}
        </div>
      ) : null}

      {/* ── Tabs: words, one lime underline. ────────────────────────────── */}
      <div id="profile-grid" className="mt-5 flex border-b border-divider px-4">
        {tabs.map((entry) => {
          const active = tab === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(entry.id)}
              className={cn(
                "relative h-11 flex-1 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {entry.label}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 -bottom-px mx-auto h-[2px] w-12 rounded-full bg-primary transition-opacity",
                  active ? "opacity-100" : "opacity-0",
                )}
              />
            </button>
          );
        })}
      </div>

      {/* ── Grid: edge-to-edge, three columns, 2px gaps, no cards. ──────── */}
      {activeQuery.isLoading ? (
        <div className="grid grid-cols-3 gap-[2px] pt-[2px]">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="aspect-square animate-pulse bg-surface-2" />
          ))}
        </div>
      ) : gridPosts.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-[13px] font-semibold text-foreground">
            {tab === "saved" ? "Nothing saved yet" : tab === "reels" ? "No reels yet" : "No posts yet"}
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {isMe
              ? tab === "saved"
                ? "Posts you save will live here."
                : "Your first post is one tap away."
              : "Nothing shared here so far."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-[2px] pt-[2px]">
          {gridPosts.map((post) => (
            <Link
              key={post.id}
              to="/p/$postId"
              params={{ postId: post.id }}
              className="relative block aspect-square overflow-hidden bg-surface-2"
            >
              {post.media_url ? (
                post.media_type === "video" ? (
                  <video
                    src={post.media_url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={post.media_url}
                    alt={post.caption?.slice(0, 80) || ""}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )
              ) : (
                <span className="flex h-full w-full items-center justify-center p-2 text-center text-[10.5px] font-medium leading-snug text-muted-foreground">
                  {post.caption?.slice(0, 60) || "Post"}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}

      {listOpen ? (
        <FollowListDialog
          open={!!listOpen}
          onOpenChange={(open) => !open && setListOpen(null)}
          userId={profile.id}
          mode={listOpen}
        />
      ) : null}
    </div>
  );
}

function StatCell({
  label,
  value,
  onClick,
}: {
  label: string;
  value: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-14 py-3 text-center transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
    >
      <span className="block text-[16px] font-extrabold leading-none tabular-nums text-foreground">
        {value}
      </span>
      <span className="mt-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </span>
    </button>
  );
}
