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
import { getBanner } from "@/lib/banner";
import { fetchMyBookmarks } from "@/lib/bookmarks";
import { cn } from "@/lib/utils";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { openStatusComposer } from "@/lib/status-composer";
import { useUserStatus } from "@/lib/user-status";
import { UserStatusPill } from "@/components/status/UserStatusPill";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ProfileHighlights } from "@/components/profile/ProfileHighlights";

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

  // Skeleton until follower/following counts load: no 0-then-jump.
  const [followerCount, setFollowerCount] = useState<number | null>(null);
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);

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
          .eq("following_id", profile!.id)
          .maybeSingle();
        if (!cancelled) setIsFollowing(!!data);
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

  const highlights = (reelsQ.data ?? []).slice(0, 8);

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
            Share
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
          {!blockStatus.data && profile.id !== RIZZ_OFFICIAL_ID && (
            <KnockButton
              to={profile.id}
              username={profile.username ?? ""}
              displayName={profile.display_name}
              mood={knockMood}
              variant="button"
              label="Request"
              className="profile-action-glass shrink-0 gap-1.5 rounded-full border-divider px-3 text-[12.5px] font-bold text-foreground hover:bg-surface-2"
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
          onClick={() => void shareProfile()}
          className="h-10 flex-1 gap-1.5 rounded-full border-divider text-[13px] font-bold text-foreground hover:bg-surface-2"
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          Share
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
            <section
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
              ) : null}
            </section>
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
              {[...new Set([...Array(3)].map((_, i) => ({ value: `tab${i}`, label: ["Main", "Activity", "Paws"][i] })))}.map((tab) => (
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
      </Tabs>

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