import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatNumber, relativeTime } from "@/lib/formatters";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";
import { Button } from "@/components/ui/button";
import { PostCard } from "@/components/PostCard";
import { fetchUserPosts } from "@/lib/posts";
import { fetchUserBadges } from "@/lib/badges";
import { BadgeLine } from "@/components/profile/BadgeInfoPopover";
import { profileBadgeLineup } from "@/lib/badges";
import { usePurify, withPurifyBadge } from "@/lib/purify";
import { canonBadges, distinctBadges } from "@/lib/badge-set";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Film,
  Hash,
  Heart,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  PawPrint,
  Share2,
  Smile,
  UserPlus,
  Users,
} from "lucide-react";
import { BadgesMark } from "@/components/BadgesMark";
import { toast } from "@/lib/toast";
import { FollowListDialog } from "@/components/social/FollowListDialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { blockUser, isBlocked, unblockUser } from "@/lib/social";
import { StatusPill } from "@/components/presence/StatusDot";
import { TrustLine } from "@/components/bounties/SafetyActions";
import { useBountyTrust } from "@/lib/bounties";
import { PresenceSheet } from "@/components/presence/PresenceSheet";
import { publicCustomStatus, publicStatusOf, statusLabel, usePresence } from "@/lib/presence";
import { useKnockMood } from "@/lib/knock";
import { KnockButton } from "@/components/knock/KnockControls";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ProfileHighlights } from "@/components/profile/ProfileHighlights";
import { CatFlex } from "@/components/profile/CatFlex";
import { ProfileEffectArt, isPageProfileEffect } from "@/components/effects/registry";
import { useWornEffects } from "@/lib/effects";
import { getBanner } from "@/lib/banner";
import { CustomEmoji } from "@/components/CustomEmoji";
import { TUTORIAL_INTERESTS } from "@/lib/emoji.js";
import { cn } from "@/lib/utils";
import { MarkdownText } from "@/components/MarkdownText";
import { renderCaptionWithTags } from "@/lib/hashtags";
import { EmojiText } from "@/components/emoji/EmojiText";

export const Route = createFileRoute("/_app/u/$username")({
  head: ({ params }) => ({ meta: [{ title: `@${params.username} · RIZZ` }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { username } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  // Null until the two counts arrive: a 0 that jumps to 428 later is a lie,
  // and a skeleton is the honest placeholder while the query is in flight.
  const [followerCount, setFollowerCount] = useState<number | null>(null);
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [listOpen, setListOpen] = useState<null | "followers" | "following">(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [activity, setActivity] = useState<ActivityTab>("posts");
  const purify = usePurify();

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
  const isMe = profile && user?.id === profile.id;
  // Presence for this profile: invisible accounts read as offline to others.
  const presenceRow = usePresence(profile?.id);
  const presenceStatus = publicStatusOf(presenceRow, Boolean(isMe));
  // Whether their app is actually open, which is the question a knock asks.
  const knockMood = useKnockMood(isMe ? null : profile?.id);
  const customStatus = publicCustomStatus(presenceRow, Boolean(isMe));
  const blockStatusKey = ["block-status", user?.id, profile?.id];
  const blockStatus = useQuery({
    queryKey: blockStatusKey,
    queryFn: () => isBlocked(user!.id, profile!.id),
    enabled: !!user && !!profile && !isMe,
  });

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    setFollowerCount(null);
    setFollowingCount(null);
    setIsFollowing(false);
    (async () => {
      const [{ count: fol, error: folError }, { count: ing, error: ingError }] = await Promise.all([
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("following_id", profile.id),
        supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", profile.id),
      ]);
      if (cancelled) return;
      // A failed count is better shown as zero than as a skeleton that never
      // resolves; the follow button still works either way.
      setFollowerCount(folError ? 0 : (fol ?? 0));
      setFollowingCount(ingError ? 0 : (ing ?? 0));
      if (user && !isMe) {
        const { data } = await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", user.id)
          .eq("following_id", profile.id)
          .maybeSingle();
        if (!cancelled) setIsFollowing(!!data);
      }
    })().catch(() => {
      if (!cancelled) {
        setFollowerCount(0);
        setFollowingCount(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile, user, isMe]);

  // Re-render the moment a custom status expires: realtime only fires on row
  // changes, and an expiry passing is silent.
  const statusExpiresAt =
    (presenceRow as { custom_status_expires_at?: string | null } | null)
      ?.custom_status_expires_at ?? null;
  useEffect(() => {
    if (!statusExpiresAt || !profile) return;
    const ms = new Date(statusExpiresAt).getTime() - Date.now();
    if (ms <= 0) {
      void qc.invalidateQueries({ queryKey: ["presence-user", profile.id] });
      return;
    }
    const t = window.setTimeout(
      () => void qc.invalidateQueries({ queryKey: ["presence-user", profile.id] }),
      Math.min(ms + 500, 2_147_483_647),
    );
    return () => window.clearTimeout(t);
  }, [statusExpiresAt, profile, qc]);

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

  // Cosmetics this member wears: every visitor sees the same frame and scene.
  const wornEffects = useWornEffects(profile?.id);
  const wornProfileEffect = wornEffects.data?.profile_effect?.slug ?? null;
  // A full-profile effect is a page wash, not a banner ornament: it is drawn
  // over the whole column (banner, cards and all) instead of inside the header.
  const pageEffect = isPageProfileEffect(wornProfileEffect) ? wornProfileEffect : null;

  const reelsQ = useQuery({
    queryKey: ["user-reels", profile?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("posts")
        .select("*")
        .eq("author_id", profile!.id)
        .eq("media_type", "video")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!profile,
  });

  const realmsQ = useQuery({
    queryKey: ["user-realms", profile?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("realms")
        .select("id,name,slug,topic,accent_color,member_count,icon_url,created_at")
        .eq("owner_id", profile!.id)
        .order("member_count", { ascending: false });
      return data ?? [];
    },
    enabled: !!profile,
  });

  const groupsQ = useQuery({
    queryKey: ["user-groups", profile?.id],
    queryFn: async () => {
    const { data: mem } = await supabase
      .from("group_members")
      .select("group_id, joined_at")
      .eq("user_id", profile!.id);
    const ids = (mem ?? []).map((m) => m.group_id);
    if (!ids.length) return [];
    const joinedAt = new Map((mem ?? []).map((m) => [m.group_id, m.joined_at]));
    const { data } = await supabase
      .from("groups")
      .select("id,name,slug,topic,accent_color,member_count,icon_url")
      .in("id", ids)
      .order("member_count", { ascending: false });
    return (data ?? []).map((group) => ({
      ...group,
      joined_at: joinedAt.get(group.id) ?? null,
    }));
    },
    enabled: !!profile,
  });

  const pawLedger = useQuery({
    queryKey: ["paw-ledger", profile?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("paw_transactions")
        .select("id, amount, kind, description, created_at")
        .eq("user_id", profile!.id)
        .order("created_at", { ascending: false })
        .limit(12);
      return data ?? [];
    },
    enabled: !!profile && !!isMe,
  });

  // Lifetime activity: the numbers the Activity tab shows. Likes, comments and
  // reactions are the ones received on this member's posts, so they come
  // straight off rows the profile already loads — no extra round trips.
  // Bounty trust is earned, not edited, so it is read from the counters rather
  // than stored on the profile row.
  const bountyTrust = useBountyTrust(profile?.id);

  const lifetime = useMemo(() => {
    const list = posts.data ?? [];
    const sum = (key: "like_count" | "comment_count" | "reaction_count") =>
      list.reduce((total, post) => total + (Number(post[key]) || 0), 0);
    return [
      { id: "posts", label: "Posts", value: list.length, icon: Hash },
      { id: "likes", label: "Likes", value: sum("like_count"), icon: Heart },
      { id: "comments", label: "Comments", value: sum("comment_count"), icon: MessageCircle },
      { id: "reactions", label: "Reactions", value: sum("reaction_count"), icon: Smile },
      { id: "followers", label: "Followers", value: followerCount ?? 0, icon: Users },
      { id: "following", label: "Following", value: followingCount ?? 0, icon: UserPlus },
      { id: "badges", label: "Badges", value: badges.data?.length ?? 0, icon: BadgesMark },
      { id: "paws", label: "Paws", value: Number(profile?.paw_balance ?? 0), icon: PawPrint },
    ];
  }, [posts.data, followerCount, followingCount, badges.data, profile?.paw_balance]);

  /** Every activity number is a door: followers lists, the gallery, the Paws page. */
  const openActivity = (id: string) => {
    if (id === "followers" || id === "following") {
      setListOpen(id);
      return;
    }
    if (id === "badges") {
      nav({ to: "/badges" });
      return;
    }
    if (id === "paws") {
      nav({ to: "/drops" });
      return;
    }
    setActivity("posts");
    document.getElementById("activity-grid")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // Recent activity: posts, reels, realms they made and communities they joined,
  // newest first.
  const recentActivity = useMemo(() => {
    const items: {
      id: string;
      kind: "post" | "reel" | "realm" | "group";
      title: string;
      detail?: string;
      at: string;
    }[] = [];
    for (const post of posts.data ?? []) {
      const detail = post.caption?.replace(/\s+/g, " ").trim();
      items.push({
        id: `post-${post.id}`,
        kind: post.media_type === "video" ? "reel" : "post",
        title: post.media_type === "video" ? "Posted a reel" : "Shared a post",
        detail: detail ? (detail.length > 72 ? `${detail.slice(0, 71)}…` : detail) : undefined,
        at: post.created_at,
      });
    }
    for (const realm of realmsQ.data ?? []) {
      items.push({
        id: `realm-${realm.id}`,
        kind: "realm",
        title: "Created a realm",
        detail: realm.name,
        at: realm.created_at,
      });
    }
    for (const group of groupsQ.data ?? []) {
      if (!group.joined_at) continue;
      items.push({
        id: `group-${group.id}`,
        kind: "group",
        title: "Joined a community",
        detail: group.name,
        at: group.joined_at,
      });
    }
    return items
      .filter((item) => !Number.isNaN(new Date(item.at).getTime()))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 8);
  }, [posts.data, realmsQ.data, groupsQ.data]);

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

  const followMut = useMutation({
    mutationFn: async () => {
      if (!user || !profile) return;
      if (isFollowing) {
        await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", profile.id);
        setFollowerCount((c) => Math.max(0, (c ?? 0) - 1));
        setIsFollowing(false);
      } else {
        await supabase.from("follows").insert({ follower_id: user.id, following_id: profile.id });
        setFollowerCount((c) => (c ?? 0) + 1);
        setIsFollowing(true);
      }
    },
    onError: (e: Error) => toast.error(e.message),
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
      <div className="text-center py-20">
        <h1 className="font-display text-2xl font-bold">Profile not found</h1>
        <p className="text-muted-foreground mt-2">@{username} doesn't exist on RIZZ.</p>
      </div>
    );
  }

  const accent = profile.accent_color || "var(--brand-signal)";
  // Only a badge this member actually earned can sit beside their name.
  const wornSlug = profile.featured_badge ?? null;
  const verified = Boolean(badges.data?.some((b) => b.slug === "verified" || b.slug === "no-cap"));
  const profileUsername = profile.username ?? username;
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
  const pageBanner = getBanner({
    banner_url: profile.banner_url,
    banner_mode: profile.banner_mode,
    banner_gradient: profile.banner_gradient,
    updated_at: profile.updated_at,
  });
  // With no gradient the header keeps the app surface; with one it melts into
  // the darkened profile theme.
  const profileSurface = pageBanner.profileBackground ? pageBanner.surface : "var(--background)";
  // The owner's one entry point to the banner editor: an invitation on a bare
  // cover, a quiet "change it" once there is art to change.
  const showAddBanner = isMe && pageBanner.mode === "none";
  const heroBannerAction = (
    <Link
      to="/settings/profile"
      search={{ part: "banner" }}
      aria-label={showAddBanner ? "Add a banner to your profile" : "Change your profile banner"}
      className="profile-glass-pill"
    >
      <ImagePlus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      {showAddBanner ? "Add banner" : "Tap to change"}
    </Link>
  );
  // Every earned mark can be tapped; the worn one keeps its ring.
  // Only the five profile marks survive, in a fixed order; Purify is injected
  // for subscribers so the subscriber badge always has its slot.
  const nameBadges = profileBadgeLineup(
    withPurifyBadge(distinctBadges(canonBadges(badges.data ?? [])), purify.active),
  );

  const headerActions = (
    <>
      {isMe ? (
        <>
          <Link to="/settings/profile" className="min-w-0 flex-1">
            <Button className="profile-action-primary w-full px-5 text-[15px]">
              Edit profile
            </Button>
          </Link>
          <Button
            variant="outline"
            size="icon"
            aria-label="Share profile"
            className="profile-action-glass h-[50px] w-[50px] shrink-0 p-0"
            onClick={() => void shareProfile()}
          >
            <Share2 className="h-[18px] w-[18px]" />
          </Button>
        </>
      ) : user ? (
        <>
          {!blockStatus.data && (
            <Button
              className="profile-action-primary min-w-[8.5rem] flex-1 gap-1.5 px-4 text-[14px]"
              onClick={() => nav({ to: "/dm/$userId", params: { userId: profile.id } })}
            >
              <MessageCircle className="h-4 w-4" /> Message
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => followMut.mutate()}
            disabled={followMut.isPending}
            className={cn(
              "profile-action-glass px-4 text-[14px]",
              isFollowing && "border-primary/35 text-primary",
            )}
          >
            {isFollowing ? "Following" : "Follow"}
          </Button>
          {!blockStatus.data && profile && profile.id !== RIZZ_OFFICIAL_ID && (
            <KnockButton
              to={profile.id}
              username={profile.username ?? ""}
              displayName={profile.display_name}
              mood={knockMood}
              variant="button"
              label="Knock"
              className="profile-action-glass shrink-0 gap-1.5 px-3 text-[13px]"
            />
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="More profile options"
                className="profile-action-glass h-[50px] w-[50px] shrink-0 p-0"
              >
                <MoreHorizontal className="h-[18px] w-[18px]" />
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
          size="icon"
          aria-label="Share profile"
          className="profile-action-glass ml-auto h-[50px] w-[50px] p-0"
          onClick={() => void shareProfile()}
        >
          <Share2 className="h-[18px] w-[18px]" />
        </Button>
      )}
    </>
  );

  return (
    <div
      // Full-bleed inside the scroll pane: the negative margins cancel main's
      // own gutters. Grow into spare viewport space, but never shrink below
      // the content height or the background would stop while the profile
      // keeps scrolling.
      className="profile-page relative isolate -mx-3 -mt-3 -mb-3 min-h-[70vh] flex-1 basis-auto shrink-0 px-3 sm:-mx-4 sm:px-4 md:-mt-4 md:-mb-4 lg:-mx-6 lg:px-6"
      style={
        pageBanner.profileBackground ? { background: pageBanner.profileBackground } : undefined
      }
    >
      <Tabs defaultValue="main">
        {/* Clip only the hero and its worn scene so effects never drift behind
            the timeline. The profile-wide gradient stays on the outer wrapper
            and continues behind tabs and scrolling profile content. */}
        <div className="relative overflow-hidden">
          {/* The hero breaks out of the page gutter in both directions and the
              wrapper — not the page — owns the clipping, so the effect art
              cannot drift sideways while the banner still reaches the edges. */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="relative z-0 -mx-3 overflow-hidden sm:-mx-4 lg:-mx-6"
          >
        <ProfileHeader
          hero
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
            verified,
            reducedMotion: Boolean(profile.reduced_motion),
          }}
          status={presenceStatus}
          statusIsSelf={Boolean(isMe)}
          overlayActions={isMe ? heroBannerAction : undefined}
          customStatus={customStatus}
          statusLine={
            <>
              {!isMe && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {statusLabel(presenceStatus)}
                </p>
              )}
              {customStatus && (customStatus.emoji || customStatus.text) ? (
                <StatusPill
                  emoji={customStatus.emoji}
                  text={customStatus.text}
                  expiresAt={presenceRow?.custom_status_expires_at ?? null}
                  onActivate={isMe ? () => setStatusOpen(true) : undefined}
                  className="mt-1.5"
                />
              ) : isMe ? (
                <StatusPill
                  emptyLabel="+ Set status"
                  onActivate={() => setStatusOpen(true)}
                  className="mt-1.5"
                />
              ) : null}
            </>
          }
          handleExtra={
            <span className="profile-glass-pill">
              <img
                src="/brand/rizz-cat-logo.svg"
                alt=""
                aria-hidden
                className="h-3.5 w-3.5 shrink-0"
              />
              Joined {joined}
            </span>
          }
          featuredBadge={
            nameBadges.length > 0 ? (
              <BadgeLine badges={nameBadges} wornSlug={wornSlug} />
            ) : undefined
          }
          avatarRing={profileSurface}
          avatarDecoration={wornEffects.data?.avatar_decoration?.slug ?? null}
          profileEffect={wornProfileEffect}
          effectOnce
          surface={profileSurface}
          gutter="clamp(16px, 4.8cqw, 30px)"
        />
          </motion.div>

          <div className="relative z-20">
        <div className="profile-action-row mt-4 px-1 md:px-2">{headerActions}</div>

        <div className="profile-stat-grid mt-4 px-1 md:px-2">
          <ProfileStat
            icon={<Hash className="h-3.5 w-3.5" />}
            label="Posts"
            value={formatNumber(posts.data?.length ?? 0)}
            loading={posts.isLoading}
            onClick={() => openActivity("posts")}
          />
          <ProfileStat
            icon={<Users className="h-3.5 w-3.5" />}
            label="Followers"
            value={followerCount === null ? "—" : formatNumber(followerCount)}
            loading={followerCount === null}
            onClick={() => setListOpen("followers")}
          />
          <ProfileStat
            icon={<UserPlus className="h-3.5 w-3.5" />}
            label="Following"
            value={followingCount === null ? "—" : formatNumber(followingCount)}
            loading={followingCount === null}
            onClick={() => setListOpen("following")}
          />
        </div>

        <button
          type="button"
          onClick={() => nav({ to: "/drops" })}
          className="profile-paws-row mx-1 md:mx-2"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <PawPrint className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-[0.13em] text-muted-foreground">
              Paws
            </span>
            <span className="mt-0.5 block font-display text-lg font-extrabold leading-none tabular-nums text-primary">
              {formatNumber(profile.paw_balance ?? 0)}
            </span>
          </span>
          <span className="text-[11px] font-semibold text-muted-foreground">Drops</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>

        {(profile.bio || profile.interests?.length > 0) && (
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            className="mt-4 rounded-2xl border border-divider bg-foreground/[0.03] p-4 backdrop-blur-sm"
            aria-label="About me"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                About me
              </h2>
              {isMe && (
                <Link
                  to="/settings/profile"
                  className="text-[11px] font-semibold text-muted-foreground transition-colors hover:text-primary"
                >
                  Edit
                </Link>
              )}
            </div>
            {profile.bio ? (
              <div className="mt-2 text-[14px] leading-relaxed text-foreground/90">
                <MarkdownText
                  text={profile.bio}
                  renderPlainText={(plain) =>
                    renderCaptionWithTags(plain).map((p, i) => {
                      if (p.tag) {
                        return (
                          <Link
                            key={i}
                            to="/tag/$tag"
                            params={{ tag: p.tag }}
                            className="font-medium text-primary hover:underline"
                          >
                            {p.text}
                          </Link>
                        );
                      }
                      if (p.mention) {
                        return (
                          <Link
                            key={i}
                            to="/u/$username"
                            params={{ username: p.mention }}
                            className="mention-highlight font-medium hover:underline"
                          >
                            {p.text}
                          </Link>
                        );
                      }
                      if (p.url) {
                        return (
                          <a
                            key={i}
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-words text-primary hover:underline"
                          >
                            {p.text}
                          </a>
                        );
                      }
                      return <EmojiText key={i} text={p.text} />;
                    })
                  }
                />
              </div>
            ) : (
              <p className="mt-2 text-[13px] italic text-muted-foreground">
                No bio yet — tap Edit to introduce yourself.
              </p>
            )}

            {bountyTrust.data && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  Bounties
                </span>
                <TrustLine stats={bountyTrust.data} />
              </div>
            )}

            {profile.interests?.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Profile interests">
                {[...new Set(profile.interests as string[])].map((interest) => {
                  const option = TUTORIAL_INTERESTS.find((item) => item.id === interest);
                  return (
                    <span
                      key={interest}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-foreground"
                    >
                      {option && <CustomEmoji name={option.emoji} className="h-3.5 w-3.5" />}
                      {interest}
                    </span>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}

        <ProfileHighlights
          profileId={profile.id}
          username={profileUsername}
          displayName={profile.display_name}
          avatarUrl={profile.avatar_url}
          isMe={Boolean(isMe)}
        />

          <div className="relative z-20 mt-4">
          <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b border-divider bg-transparent p-0">
            {[
              { value: "main", label: "Main" },
              { value: "activity", label: "Activity" },
              { value: "paws", label: "Paws" },
              // The cat is a Flex, never the profile picture, so every profile
              // gets the tab: yours is where you make one, someone else's shows
              // theirs or says they have not made one yet.
              { value: "flexes", label: "Flexes" },
            ].map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="relative h-11 rounded-none border-b-2 border-transparent bg-transparent px-4 text-[13px] font-bold text-muted-foreground shadow-none transition-colors after:absolute after:inset-x-3 after:-bottom-[1px] after:h-[2px] after:rounded-full after:bg-primary after:opacity-0 after:transition-opacity after:duration-150 after:content-[''] hover:text-primary-foreground data-[state=active]:bg-transparent data-[state=active]:text-primary-foreground data-[state=active]:shadow-none data-[state=active]:after:opacity-100"
              >
                {tab.label}
              </TabsTrigger>
            ))}
            </TabsList>
          </div>
          </div>

        {pageEffect && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          >
            <ProfileEffectArt
              slug={pageEffect}
              animated={!profile.reduced_motion}
              once
            />
          </div>
        )}
        </div>

        <TabsContent value="main" className="mt-4">
            <div
              className="mb-3 flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Activity"
            >
              {(
                [
                  { id: "posts", label: "Posts", icon: Hash, count: posts.data?.length ?? null },
                  { id: "reels", label: "Reels", icon: Film, count: reelsQ.data?.length ?? null },
                  {
                    id: "realms",
                    label: "Realms",
                    icon: Hash,
                    count: realmsQ.data?.length ?? null,
                  },
                  {
                    id: "groups",
                    label: "Groups",
                    icon: Users,
                    count: groupsQ.data?.length ?? null,
                  },
                ] as const
              ).map((tab) => {
                const active = activity === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActivity(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active
                        ? "border-divider bg-foreground/[0.09] text-foreground"
                        : "border-divider bg-transparent text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                    )}
                  >
                    <tab.icon className="h-3.5 w-3.5" />
                    {tab.label}
                    {tab.count !== null && (
                      <span className={cn("tabular-nums", active ? "text-primary" : "opacity-70")}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activity}
                initial={{ opacity: 0, scale: 0.995 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.995 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                {activity === "posts" && (
                  <div className="space-y-3">
                    {posts.isLoading ? (
                      <div className="h-40 animate-pulse rounded-2xl glass" />
                    ) : posts.data?.length === 0 ? (
                      <EmptyState
                        icon={<Hash className="h-5 w-5" />}
                        label="No posts yet"
                        hint={
                          isMe ? "Your first post is one tap away." : "Nothing shared here so far."
                        }
                      />
                    ) : (
                      posts.data?.map((p) => <PostCard key={p.id} post={p} />)
                    )}
                  </div>
                )}

                {activity === "reels" &&
                  (reelsQ.isLoading ? (
                    <div className="h-40 animate-pulse rounded-2xl glass" />
                  ) : reelsQ.data?.length === 0 ? (
                    <EmptyState icon={<Film className="h-5 w-5" />} label="No reels yet" />
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5 md:gap-2">
                      {reelsQ.data?.map((r) => (
                        <Link
                          key={r.id}
                          to="/reels"
                          className="group relative aspect-[9/16] overflow-hidden rounded-xl glass"
                        >
                          <video
                            src={r.media_url ?? undefined}
                            className="h-full w-full object-cover"
                            muted
                            playsInline
                            preload="metadata"
                          />
                          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-overlay/70 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
                            <div className="flex items-center gap-1 text-xs">
                              <Heart className="h-3 w-3" />
                              {r.like_count}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ))}

                {activity === "realms" &&
                  (realmsQ.isLoading ? (
                    <div className="h-24 animate-pulse rounded-2xl glass" />
                  ) : realmsQ.data?.length === 0 ? (
                    <EmptyState icon={<Hash className="h-5 w-5" />} label="No realms owned" />
                  ) : (
                    <div className="space-y-2">
                      {realmsQ.data?.map((c) => (
                        <Link
                          key={c.id}
                          to="/r/$slug"
                          params={{ slug: c.slug }}
                          className="block min-h-[56px] rounded-xl glass p-3 transition-colors hover:bg-foreground/5"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-10 w-10 items-center justify-center rounded-xl font-bold"
                              style={{
                                background: `linear-gradient(135deg, ${c.accent_color || accent}, var(--brand-paper-dim))`,
                              }}
                            >
                              #
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-semibold">{c.name}</div>
                              {c.topic && (
                                <div className="truncate text-xs text-muted-foreground">
                                  {c.topic}
                                </div>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {c.member_count} members
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ))}

                {activity === "groups" &&
                  (groupsQ.isLoading ? (
                    <div className="h-24 animate-pulse rounded-2xl glass" />
                  ) : groupsQ.data?.length === 0 ? (
                    <EmptyState
                      icon={<Users className="h-5 w-5" />}
                      label="Not in any groups yet"
                    />
                  ) : (
                    <div className="space-y-2">
                      {groupsQ.data?.map((g) => (
                        <Link
                          key={g.id}
                          to="/g/$id"
                          params={{ id: g.id }}
                          className="block min-h-[56px] rounded-xl glass p-3 transition-colors hover:bg-foreground/5"
                        >
                          <div className="flex items-center gap-3">
                            {g.icon_url ? (
                              <img
                                src={g.icon_url}
                                width={40}
                                height={40}
                                loading="lazy"
                                decoding="async"
                                className="h-10 w-10 rounded-xl object-cover"
                                alt=""
                              />
                            ) : (
                              <div
                                className="flex h-10 w-10 items-center justify-center rounded-xl font-bold"
                                style={{
                                  background: `linear-gradient(135deg, ${g.accent_color || accent}, var(--brand-paper-dim))`,
                                }}
                              >
                                {g.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-semibold">{g.name}</div>
                              {g.topic && (
                                <div className="truncate text-xs text-muted-foreground">
                                  {g.topic}
                                </div>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">{g.member_count}</div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ))}
              </motion.div>
            </AnimatePresence>
          </TabsContent>

          <TabsContent value="activity" className="mt-4">
            <section
              aria-label="Lifetime activity"
              className="rounded-2xl border border-divider bg-foreground/[0.03] p-4 backdrop-blur-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Lifetime activity
                </h2>
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
                  All time
                </span>
              </div>
              <div id="activity-grid" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {lifetime.map(({ id, label, value, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => openActivity(id)}
                    className="rounded-xl border border-divider bg-foreground/[0.025] p-3 text-left transition-colors hover:border-divider hover:bg-foreground/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-lg border border-divider bg-foreground/[0.04] text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <p className="mt-2 font-display text-lg font-bold leading-none tabular-nums text-foreground">
                      {formatNumber(value)}
                    </p>
                    <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      {label}
                    </p>
                  </button>
                ))}
              </div>
            </section>

            <section
              aria-label="Recent activity"
              className="mt-3 overflow-hidden rounded-2xl border border-divider bg-foreground/[0.03] backdrop-blur-sm"
            >
              <div className="flex items-center justify-between gap-3 px-4 pt-3.5">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Recent activity
                </h2>
                {recentActivity.length > 0 && (
                  <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground/70">
                    Latest {relativeTime(recentActivity[0].at).text}
                  </span>
                )}
              </div>
              {recentActivity.length === 0 ? (
                <p className="px-4 py-4 text-[13px] text-muted-foreground">
                  {isMe
                    ? "Nothing yet — your first post starts the trail."
                    : "No public activity yet."}
                </p>
              ) : (
                <ul className="mt-1 divide-y divide-divider">
                  {recentActivity.map((item) => {
                    const Icon =
                      item.kind === "reel" ? Film : item.kind === "group" ? Users : Hash;
                    const when = relativeTime(item.at);
                    return (
                      <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-divider bg-foreground/[0.04] text-muted-foreground">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-foreground">
                            {item.title}
                          </span>
                          {item.detail && (
                            <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                              {item.detail}
                            </span>
                          )}
                        </span>
                        <time
                          dateTime={item.at}
                          title={when.fullDate}
                          className="shrink-0 text-[11px] tabular-nums text-muted-foreground"
                        >
                          {when.text}
                        </time>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </TabsContent>

          <TabsContent value="paws" className="mt-4">
            <PawsBreakdown
              balance={Number(profile.paw_balance ?? 0)}
              earned={Number(profile.paw_earned ?? profile.paw_balance ?? 0)}
              ledger={(pawLedger.data ?? []) as PawLedgerRow[]}
              loading={pawLedger.isLoading}
              isMe={Boolean(isMe)}
              accent={accent}
            />
          </TabsContent>

          <TabsContent value="flexes" className="mt-4">
            <CatFlex profile={profile as Record<string, unknown> & { username?: string | null }} isMe={Boolean(isMe)} />
          </TabsContent>
      </Tabs>

        {listOpen && (
          <FollowListDialog
            open={!!listOpen}
            onOpenChange={(v) => !v && setListOpen(null)}
            userId={profile.id}
            mode={listOpen}
          />
        )}
        {isMe && <PresenceSheet open={statusOpen} onOpenChange={setStatusOpen} />}
    </div>
  );
}

function ProfileStat({
  icon,
  label,
  value,
  loading,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  loading?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-busy={loading || undefined}
      className="profile-stat-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
    >
      <span className="profile-stat-card__icon">{icon}</span>
      {loading ? (
        <>
          <span className="profile-stat-skeleton" aria-hidden="true" />
          <span className="sr-only">{label} loading</span>
        </>
      ) : (
        <span className="profile-stat-card__value">{value}</span>
      )}
      <span className="profile-stat-card__label">{label}</span>
    </button>
  );
}

function EmptyState({ label, hint, icon }: { label: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="glass rounded-2xl border border-divider p-10 text-center">
      {icon && (
        <span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full border border-divider bg-foreground/[0.04] text-muted-foreground">
          {icon}
        </span>
      )}
      <p className="text-sm font-semibold text-foreground">{label}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

type ActivityTab = "posts" | "reels" | "realms" | "groups";

type PawLedgerRow = {
  id: string;
  amount: number;
  kind: string;
  description: string | null;
  created_at: string;
};

export function PawsBreakdown({
  balance,
  earned,
  ledger,
  loading,
  isMe,
  accent,
}: {
  balance: number;
  earned: number;
  ledger: PawLedgerRow[];
  loading: boolean;
  isMe: boolean;
  accent: string;
}) {
  const spent = Math.max(earned - balance, 0);
  const stats = [
    { label: "Lifetime earned", value: earned, note: "Bounties and legacy transfers" },
    { label: "Spent", value: spent, note: "Effects and avatar decorations" },
  ];

  return (
    <div className="space-y-4">
      <div className="border border-divider bg-card rounded-2xl p-6 text-center">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Paws balance</div>
        <div
          className="font-display text-5xl font-bold mt-2 flex items-center justify-center gap-2"
          style={{ color: accent }}
        >
          <PawPrint className="h-8 w-8" />
          {formatNumber(balance)}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {isMe ? "Your spendable Paws." : "Paws are earned by claiming bounties."}
        </p>
      </div>

      <div className="glass rounded-3xl p-5 grid gap-3 sm:grid-cols-2">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-divider bg-foreground/[0.02] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {stat.label}
            </p>
            <p className="font-display text-2xl font-bold mt-1">{formatNumber(stat.value)}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">{stat.note}</p>
          </div>
        ))}
      </div>

      {isMe && (
        <div className="glass rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold">Recent Paws activity</h3>
            <PawPrint className="h-4 w-4 text-primary" />
          </div>
          {loading ? (
            <div className="mt-3 h-20 animate-pulse rounded-2xl bg-foreground/5" />
          ) : ledger.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              No Paws activity yet. Claim a bounty to start earning.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-divider">
              {ledger.slice(0, 8).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {row.description || (row.amount > 0 ? "Paws earned" : "Paws spent")}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(row.created_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-display font-bold tabular-nums ${
                      row.amount > 0 ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {row.amount > 0 ? "+" : ""}
                    {formatNumber(row.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          to="/drops"
          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground"
        >
          <PawPrint className="h-4 w-4" /> Earn Paws
        </Link>
      </div>
    </div>
  );
}
