import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatNumber, relativeTime } from "@/lib/formatters";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { MarkdownText } from "@/components/MarkdownText";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWornEffects } from "@/lib/effects";
import { ProfileEffectArt, isPageProfileEffect } from "@/components/effects/registry";
import { publicCustomStatus, publicStatusOf, usePresence } from "@/lib/presence";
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
  Activity,
  Bookmark,
  Calendar,
  Film,
  Hash,
  Heart,
  ImagePlus,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Share2,
  Smile,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { BadgesMark } from "@/components/BadgesMark";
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

type ProfileTab = "main" | "reels" | "activity" | "saved";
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
  const [tab, setTab] = useState<ProfileTab>("main");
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
  const presenceRow = usePresence(profile?.id);
  const presenceStatus = publicStatusOf(presenceRow, isMe);
  const customStatus = publicCustomStatus(presenceRow, isMe);
  const wornEffects = useWornEffects(profile?.id);

  // Activity tab: realms this member created or joined, newest first.
  const activityRealms = useQuery({
    queryKey: ["profile-activity-realms", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const [{ data: owned }, { data: joined }] = await Promise.all([
        supabase
          .from("realms")
          .select("id, name, created_at")
          .eq("owner_id", profile!.id)
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("realm_members")
          .select("joined_at, realm:realms!realm_members_realm_id_fkey(id, name)")
          .eq("user_id", profile!.id)
          .order("joined_at", { ascending: false })
          .limit(8),
      ]);
      return { owned: owned ?? [], joined: joined ?? [] };
    },
  });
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
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["profile", username] }),
        refreshProfile(),
      ]);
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
  const earnedBadges = distinctBadges(canonBadges(badges.data ?? []));
  const nameBadges = profileBadgeLineup(withPurifyBadge(earnedBadges, purify.active));
  const isVerified = earnedBadges.some(
    (badge) => badge.slug === "verified" || badge.slug === "no-cap",
  );
  const wornProfileEffect = wornEffects.data?.profile_effect?.slug ?? null;
  const pageEffect = isPageProfileEffect(wornProfileEffect) ? wornProfileEffect : null;
  // With no gradient the header keeps the app surface; with one it melts into
  // the darkened profile theme.
  const profileSurface = pageBanner.profileBackground ? pageBanner.surface : "var(--background)";
  const showAddBanner = isMe && pageBanner.mode === "none";
  const highlights = (reelsQ.data ?? []).slice(0, 8);
  const tabs: Array<{ value: ProfileTab; label: string }> = [
    { value: "main", label: "Posts" },
    { value: "reels", label: "Reels" },
    { value: "activity", label: "Activity" },
    ...(isMe ? [{ value: "saved" as const, label: "Saved" }] : []),
  ];

  const sum = (field: "like_count" | "comment_count" | "reaction_count") =>
    (posts.data ?? []).reduce((total, post) => total + (Number(post[field]) || 0), 0);
  const activityCounters = [
    { label: "Posts", value: formatNumber(posts.data?.length ?? 0), icon: Hash },
    { label: "Likes", value: formatNumber(sum("like_count")), icon: Heart },
    { label: "Comments", value: formatNumber(sum("comment_count")), icon: MessageSquare },
    { label: "Reactions", value: formatNumber(sum("reaction_count")), icon: Smile },
    { label: "Followers", value: formatNumber(followerCount), icon: Users },
    { label: "Following", value: formatNumber(followingCount), icon: UserPlus },
    { label: "Badges", value: badges.data?.length ?? 0, icon: BadgesMark },
    {
      label: "Paws",
      value: formatNumber(Number(profile.paws_balance ?? profile.paws ?? 0) || 0),
      icon: Hash,
    },
  ];
  const recentActivity = [
    ...(posts.data ?? []).map((post) => ({
      at: post.created_at,
      text: "Shared a post",
      detail: post.caption?.trim().slice(0, 60) || undefined,
    })),
    ...(reelsQ.data ?? []).map((reel) => ({
      at: (reel as { created_at?: string }).created_at ?? "",
      text: "Posted a reel",
      detail: reel.caption?.trim().slice(0, 60) || undefined,
    })),
    ...(activityRealms.data?.owned ?? []).map((realm) => ({
      at: realm.created_at as string,
      text: "Created a realm",
      detail: realm.name as string,
    })),
    ...(activityRealms.data?.joined ?? []).map((row) => ({
      at: (row as { joined_at?: string }).joined_at ?? "",
      text: "Joined a community",
      detail: (row.realm as { name?: string } | null)?.name,
    })),
  ]
    .filter((item) => item.at)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 8);
  const gridPosts: GridPost[] =
    tab === "saved"
      ? (savedQ.data ?? [])
      : tab === "reels"
        ? (reelsQ.data ?? [])
        : (posts.data ?? []);
  const activeQuery = tab === "saved" ? savedQ : tab === "reels" ? reelsQ : posts;

  const postGrid = (
    <>
      {activeQuery.isLoading ? (
        <div className="grid grid-cols-3 gap-[2px] pt-[2px]">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="aspect-square animate-pulse bg-surface-2" />
          ))}
        </div>
      ) : gridPosts.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-[13px] font-semibold text-foreground">
            {tab === "saved"
              ? "Nothing saved yet"
              : tab === "reels"
                ? "No reels yet"
                : "No posts yet"}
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
              className="group relative block aspect-square overflow-hidden bg-surface-2"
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
    </>
  );

  return (
    <div
      className="profile-page -mx-3 -mt-3 -mb-3 min-h-[70vh] flex-1 basis-auto shrink-0 sm:-mx-4 md:-mt-4 md:-mb-4 lg:-mx-6"
      style={
        pageBanner.profileBackground ? { background: pageBanner.profileBackground } : undefined
      }
    >
      <input
        ref={bannerInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => void uploadBanner(event)}
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as ProfileTab)}>
        <div className="relative overflow-hidden">
          {/* ── Shared header: banner, ringed avatar, presence dot, name + badges ── */}
          <ProfileHeader
            user={{
              id: profile.id,
              username: profileUsername,
              displayName: profile.display_name,
              avatarUrl: profile.avatar_url,
              bannerUrl: profile.banner_url,
              bannerMode: profile.banner_mode,
              bannerGradient: profile.banner_gradient,
              updatedAt: profile.updated_at,
              accentColor: profile.accent_color,
              verified: isVerified,
              reducedMotion: Boolean(profile.reduced_motion),
            }}
            status={presenceStatus}
            statusIsSelf={Boolean(isMe)}
            customStatus={customStatus}
            overlayActions={
              <>
                <span className="profile-glass-pill">OG · {joinedYear}</span>
                {isMe ? (
                  showAddBanner ? (
                    <Link
                      to="/settings/profile"
                      search={{ part: "banner" }}
                      aria-label="Add a banner to your profile"
                      className="profile-glass-pill"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Add banner
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={bannerUploading}
                      aria-label="Change your profile banner"
                      onClick={() => bannerInput.current?.click()}
                      className="profile-glass-pill"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      {bannerUploading ? "Uploading…" : "Tap to change"}
                    </button>
                  )
                ) : null}
              </>
            }
            statusLine={
              <div className="mt-2">
                <UserStatusPill
                  status={userStatus}
                  onActivate={isMe ? openStatusComposer : undefined}
                  emptyLabel={isMe ? "Set a status" : undefined}
                  className="max-w-full"
                />
              </div>
            }
            handleExtra={
              <span className="profile-glass-pill">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Joined {joined}
              </span>
            }
            featuredBadge={
              nameBadges.length > 0 ? (
                <BadgeLine badges={nameBadges} wornSlug={wornSlug} />
              ) : undefined
            }
            avatarRing={profileSurface}
            avatarGlow={false}
            avatarDecoration={wornEffects.data?.avatar_decoration?.slug ?? null}
            profileEffect={wornProfileEffect}
            effectOnce
            surface={profileSurface}
            gutter="clamp(16px, 4.8cqw, 30px)"
          />

          {/* ── About: the bio, rendered with markdown like everywhere else ── */}
          {/* ── Stats (Instagram-style): big numbers, plain labels ─────── */}
          <div className="grid grid-cols-3 px-6 pt-3">
            <StatCell
              label="Posts"
              value={formatNumber(posts.data?.length ?? 0)}
              onClick={() => {
                setTab("main");
                document
                  .getElementById("profile-grid")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
            <StatCell
              label="Followers"
              value={formatNumber(followerCount)}
              onClick={() => setListOpen("followers")}
            />
            <StatCell
              label="Following"
              value={formatNumber(followingCount)}
              onClick={() => setListOpen("following")}
            />
          </div>

          {/* ── Bio: plain left-aligned text, Instagram-style ── */}
          {profile.bio ? (
            <section aria-label="About" className="px-4 pt-2.5">
              <MarkdownText
                text={profile.bio}
                className="whitespace-pre-wrap text-[14px] leading-snug text-foreground"
              />
              <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> Member since {joined}
              </p>
            </section>
          ) : null}

          {/* ── Actions ─────────────────────────────────────────────────────── */}
          <div className="mt-4 flex flex-wrap items-center gap-2 px-4">
            {isMe ? (
              <>
                <Link to="/settings/profile" className="min-w-0 flex-1">
                  <Button className="h-11 w-full rounded-full border-0 bg-surface-2 text-[14px] font-semibold text-foreground hover:bg-surface-3">
                    Edit profile
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => void shareProfile()}
                  className="h-11 gap-1.5 rounded-full border-0 bg-surface-2 px-4 text-[14px] font-semibold text-foreground hover:bg-surface-3"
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
                    className="h-11 min-w-0 flex-1 rounded-full border-0 bg-surface-2 text-[14px] font-semibold text-foreground hover:bg-surface-3"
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
                    "h-11 rounded-full border-0 px-5 text-[14px] font-semibold",
                    isFollowing
                      ? "bg-surface-2 text-foreground hover:bg-surface-3"
                      : "bg-primary text-primary-foreground hover:bg-primary/90",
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
                    className="h-11 shrink-0 gap-1.5 rounded-full border-0 bg-surface-2 px-4 text-[13px] font-semibold text-foreground hover:bg-surface-3"
                  />
                ) : null}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="More profile options"
                      className="h-11 w-11 rounded-full border-0 bg-surface-2 hover:bg-surface-3"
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
                  <span className="h-[68px] w-[68px] overflow-hidden rounded-full border border-divider bg-surface-2 transition-transform duration-300 group-hover:scale-105">
                    {reel.media_type === "video" && reel.media_url ? (
                      <video
                        src={reel.media_url}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : reel.media_url ? (
                      <img
                        src={reel.media_url}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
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
          <div id="profile-grid" className="mt-4">
            <TabsList className="flex h-auto w-full rounded-none border-t border-divider bg-transparent p-0">
              {tabs.map((entry) => (
                <TabsTrigger
                  key={entry.value}
                  value={entry.value}
                  aria-label={entry.label}
                  title={entry.label}
                  className="relative h-12 flex-1 rounded-none border-0 bg-transparent p-0 text-muted-foreground shadow-none transition-colors after:absolute after:inset-x-0 after:-top-px after:h-[2px] after:bg-foreground after:opacity-0 after:transition-opacity after:content-[''] hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:after:opacity-100"
                >
                  {entry.value === "main" ? (
                    <LayoutGrid className="h-6 w-6" aria-hidden="true" />
                  ) : entry.value === "reels" ? (
                    <Film className="h-6 w-6" aria-hidden="true" />
                  ) : entry.value === "activity" ? (
                    <Activity className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-6 w-6" aria-hidden="true" />
                  )}
                  <span className="sr-only">{entry.label}</span>
                </TabsTrigger>
              ))}
            </TabsList>

            {pageEffect && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
              >
                <ProfileEffectArt slug={pageEffect} animated={!profile.reduced_motion} once />
              </div>
            )}
          </div>
        </div>

        <TabsContent value="main">{postGrid}</TabsContent>
        <TabsContent value="reels">{postGrid}</TabsContent>
        <TabsContent value="activity">
          <section aria-label="Activity" className="px-4 pt-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Lifetime activity
            </h2>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {activityCounters.map((counter) => (
                <div
                  key={counter.label}
                  className="rounded-2xl border border-divider bg-surface/60 px-2 py-3 text-center backdrop-blur-sm"
                >
                  <counter.icon
                    className="mx-auto h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="mt-1.5 text-[15px] font-extrabold tabular-nums text-foreground">
                    {counter.value}
                  </p>
                  <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    {counter.label}
                  </p>
                </div>
              ))}
            </div>
            <h3 className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Recent activity
            </h3>
            {recentActivity.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-muted-foreground">
                Nothing here yet.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-divider">
                {recentActivity.map((item, index) => (
                  <li key={`${item.at}-${index}`} className="flex items-baseline gap-2 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground">
                      {item.text}
                      {item.detail ? (
                        <span className="font-normal text-muted-foreground"> · {item.detail}</span>
                      ) : null}
                    </span>
                    <span
                      className="shrink-0 text-[11px] text-muted-foreground"
                      title={relativeTime(item.at).fullDate}
                    >
                      {relativeTime(item.at).text}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </TabsContent>
        {isMe ? <TabsContent value="saved">{postGrid}</TabsContent> : null}
      </Tabs>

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
      className="py-1 text-center transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
    >
      <span className="block text-[20px] font-extrabold leading-tight tabular-nums text-foreground">
        {value}
      </span>
      <span className="block text-[13px] leading-tight text-muted-foreground">{label}</span>
    </button>
  );
}
