import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Eye,
  Gift,
  Heart,
  Loader2,
  PawPrint,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { SwipeSheet } from "@/components/ui/swipe-sheet";
import { useAuth } from "@/lib/auth";
import { getBanner } from "@/lib/banner";
import { defaultAvatarFor } from "@/lib/default-avatars";
import { formatNumber } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import {
  AvatarDecorationArt,
  ProfileEffectArt,
  hasEffectArt,
  isPageProfileEffect,
} from "@/components/effects/registry";
import {
  EFFECT_CATEGORIES,
  RARITY_LABEL,
  RARITY_TINT,
  equipEffect,
  formatCardPrice,
  invalidateEffects,
  purchaseEffect,
  unequipEffect,
  useEffectCatalogue,
  useOwnedEffects,
  useWornEffects,
  type Effect,
} from "@/lib/effects";
import { toast } from "@/lib/toast";

export const Route = createFileRoute("/_app/shop")({
  head: () => ({ meta: [{ title: "Effects shop · RIZZ" }] }),
  component: ShopPage,
});

/**
 * The effects shop.
 *
 * Two shelves share one page: avatar decorations (a frame cut around the photo)
 * and profile effects (a scene over the banner). Every card is live art, not a
 * screenshot, and tapping one opens the effect worn on a real profile header so
 * the decision is made on the thing the member will actually see.
 */
function ShopPage() {
  const { user, profile, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const catalogue = useEffectCatalogue();
  const owned = useOwnedEffects(user?.id);
  const worn = useWornEffects(user?.id);
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const [previewMode, setPreviewMode] = useState<"profile" | "solo">("profile");
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("rizz:shop-favorites") ?? "[]");
      return new Set(Array.isArray(raw) ? raw.filter((v) => typeof v === "string") : []);
    } catch {
      return new Set();
    }
  });
  const toggleFavorite = (slug: string) =>
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      try {
        localStorage.setItem("rizz:shop-favorites", JSON.stringify([...next]));
      } catch {
        /* private mode: favorites just do not persist */
      }
      return next;
    });

  const openEffect = (slug: string) => {
    setPreviewMode("profile");
    setOpenSlug(slug);
  };

  const balance = Number(profile?.paw_balance ?? 0);
  const ownedBySlug = useMemo(
    () => new Map((owned.data ?? []).map((entry) => [entry.effect.slug, entry])),
    [owned.data],
  );
  const effects = (catalogue.data ?? []).filter((effect) => hasEffectArt(effect.slug));
  const staged = effects.find((effect) => effect.slug === openSlug) ?? null;
  const featured = effects.length ? effects[effects.length - 1] : null;
  const visibleEffects = favoritesOnly
    ? effects.filter((effect) => favorites.has(effect.slug))
    : effects;

  const buy = useMutation({
    mutationFn: (effect: Effect) => purchaseEffect(effect.slug),
    onSuccess: async (_result, effect) => {
      toast.success(`${effect.name} unlocked and worn`);
      invalidateEffects(qc, user?.id);
      await refreshProfile();
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't unlock that effect"),
  });

  const wear = useMutation({
    mutationFn: (effect: Effect) => equipEffect(effect.slug),
    onSuccess: (_result, effect) => {
      toast.success(`${effect.name} equipped`);
      invalidateEffects(qc, user?.id);
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't equip that effect"),
  });

  const remove = useMutation({
    mutationFn: (effect: Effect) => unequipEffect(effect.slug),
    onSuccess: (_result, effect) => {
      toast.success(`${effect.name} removed`);
      invalidateEffects(qc, user?.id);
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't remove that effect"),
  });

  const avatarSrc = profile?.avatar_url ?? defaultAvatarFor(profile?.username ?? user?.id ?? "you");
  const banner = getBanner({
    banner_url: profile?.banner_url ?? null,
    banner_mode: profile?.banner_mode ?? null,
    banner_gradient: profile?.banner_gradient ?? null,
    updated_at: profile?.updated_at ?? null,
  });

  const state = (effect: Effect) => {
    const entry = ownedBySlug.get(effect.slug);
    return {
      owned: !!entry,
      equipped: !!entry?.equipped,
    };
  };

  return (
    <div className="mx-auto w-full max-w-5xl pb-16">
      {/* Discord Shop chrome: close, title, balance, wishlist. */}
      <header className="flex items-center gap-2 px-1 pt-1">
        <Link
          to="/feed"
          aria-label="Close shop"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </Link>
        <h1 className="flex items-center gap-2 font-display text-[20px] font-extrabold tracking-tight text-foreground">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
          Shop
        </h1>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setBalanceOpen(true)}
          aria-label={`Your Paws balance: ${formatNumber(balance)}`}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-foreground/[0.07] px-3.5 text-[14px] font-extrabold text-foreground transition-transform active:scale-95"
        >
          <PawPrint className="h-4 w-4 text-danger" aria-hidden="true" />
          {formatNumber(balance)}
        </button>
        <button
          type="button"
          onClick={() => setFavoritesOnly((value) => !value)}
          aria-pressed={favoritesOnly}
          aria-label="Show wishlist only"
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors active:scale-95 ${
            favoritesOnly
              ? "bg-danger/15 text-danger"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Heart className={`h-5 w-5 ${favoritesOnly ? "fill-danger" : ""}`} aria-hidden="true" />
        </button>
      </header>

      {/* Promo strip (dismissible), Discord-style. */}
      {!promoDismissed && featured && (
        <div className="mt-2 flex items-center gap-2 rounded-full bg-gradient-to-r from-primary/35 via-primary/15 to-transparent py-2 pl-3 pr-1.5">
          <Tag className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-foreground">
            New in the shop: {featured.name} just dropped
          </p>
          <button
            type="button"
            aria-label="Dismiss promotion"
            onClick={() => setPromoDismissed(true)}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Hero drop banner: the newest effect, worn big. */}
      {featured && (
        <button
          type="button"
          onClick={() => openEffect(featured.slug)}
          className="group relative mt-3 block h-[168px] w-full overflow-hidden rounded-[24px] border border-divider text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{
            background: `linear-gradient(115deg, color-mix(in srgb, ${featured.preview_color} 42%, transparent), var(--surface-2) 62%)`,
          }}
        >
          <span
            className="absolute inset-y-0 right-0 flex items-center gap-3 pr-6"
            aria-hidden="true"
          >
            {effects
              .filter((effect) => effect.type === "avatar_decoration")
              .slice(-3)
              .map((effect, i) => (
                <span
                  key={effect.slug}
                  className="relative hidden h-20 w-20 shrink-0 sm:block"
                  style={{
                    transform: `translateY(${i % 2 === 0 ? -10 : 12}px) rotate(${i % 2 === 0 ? -4 : 5}deg)`,
                  }}
                >
                  <AvatarDecorationArt slug={effect.slug} className="z-0" />
                  <img
                    src={avatarSrc}
                    alt=""
                    className="relative z-[1] h-full w-full rounded-full object-cover ring-2 ring-background"
                  />
                </span>
              ))}
            <span className="relative block h-24 w-24 shrink-0">
              <AvatarDecorationArt slug={featured.slug} className="z-0" />
              <img
                src={avatarSrc}
                alt=""
                className="relative z-[1] h-full w-full rounded-full object-cover ring-2 ring-background"
              />
            </span>
          </span>
          <span className="absolute inset-y-0 left-0 flex max-w-[62%] flex-col justify-center gap-1 p-5">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary">
              New drop
            </span>
            <span className="font-display text-[26px] font-extrabold leading-none tracking-tight text-foreground">
              {featured.name}
            </span>
            <span className="line-clamp-2 text-[12.5px] leading-snug text-muted-foreground">
              {featured.description}
            </span>
            <span className="mt-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11.5px] font-extrabold text-primary-foreground">
              <PawPrint className="h-3 w-3" aria-hidden="true" />
              {formatNumber(featured.paw_price)} Paws
            </span>
          </span>
        </button>
      )}

      {catalogue.isError && (
        <p className="mt-4 rounded-xl border border-divider bg-foreground/[0.03] p-4 text-[13px] text-muted-foreground">
          The shop couldn&apos;t load. Pull to refresh and try again.
        </p>
      )}

      {/* Collections: horizontal premium rails, Shop All opens the grid. */}
      {EFFECT_CATEGORIES.map((category) => {
        const items = visibleEffects.filter((effect) => effect.type === category.type);
        const expanded = expandedCategory === category.type;
        return (
          <section key={category.type} className="mt-7" aria-label={category.label}>
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="font-display text-[17px] font-extrabold tracking-tight text-foreground">
                {category.label}
              </h2>
              <button
                type="button"
                onClick={() => setExpandedCategory(expanded ? null : category.type)}
                className="shrink-0 rounded-lg bg-foreground/[0.08] px-3 py-1.5 text-[12px] font-bold text-foreground transition-transform active:scale-95"
              >
                {expanded ? "Show less" : "Shop All"}
              </button>
            </div>
            <p className="px-1 pt-1 text-[12.5px] leading-5 text-muted-foreground">
              {category.blurb}
            </p>

            {catalogue.isLoading ? (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-52 animate-pulse rounded-[22px] border border-divider bg-foreground/[0.03]"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <p className="mt-3 rounded-xl border border-divider bg-foreground/[0.03] p-4 text-[13px] text-muted-foreground">
                {favoritesOnly
                  ? "Nothing wishlisted here yet — tap a heart to save it."
                  : "The shelves are being restocked. Check back in a moment."}
              </p>
            ) : expanded ? (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {items.map((effect) => (
                  <ShopCard
                    key={effect.slug}
                    effect={effect}
                    avatarSrc={avatarSrc}
                    bannerBackground={banner.background}
                    owned={state(effect).owned}
                    equipped={state(effect).equipped}
                    favorite={favorites.has(effect.slug)}
                    onOpen={() => openEffect(effect.slug)}
                    onToggleFavorite={() => toggleFavorite(effect.slug)}
                  />
                ))}
              </div>
            ) : (
              <div className="-mx-1 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {items.map((effect) => (
                  <ShopCard
                    key={effect.slug}
                    effect={effect}
                    avatarSrc={avatarSrc}
                    bannerBackground={banner.background}
                    owned={state(effect).owned}
                    equipped={state(effect).equipped}
                    favorite={favorites.has(effect.slug)}
                    onOpen={() => openEffect(effect.slug)}
                    onToggleFavorite={() => toggleFavorite(effect.slug)}
                    rail
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}

      {staged &&
        (isMobile ? (
          <SwipeSheet
            open={!!staged}
            onOpenChange={(open) => !open && setOpenSlug(null)}
            title={`${staged.name} preview`}
            className="z-[100] max-h-[92dvh]"
            bodyClassName="p-0 pb-0"
          >
            <ShopDetailBody
              effect={staged}
              avatarSrc={avatarSrc}
              banner={banner}
              profile={profile}
              wornAvatarSlug={worn.data?.avatar_decoration?.slug ?? null}
              wornProfileSlug={worn.data?.profile_effect?.slug ?? null}
              previewMode={previewMode}
              onTogglePreviewMode={() =>
                setPreviewMode((mode) => (mode === "profile" ? "solo" : "profile"))
              }
              owned={state(staged).owned}
              equipped={state(staged).equipped}
              balance={balance}
              favorite={favorites.has(staged.slug)}
              onToggleFavorite={() => toggleFavorite(staged.slug)}
              signedIn={!!user}
              buying={buy.isPending}
              wearing={wear.isPending}
              removing={remove.isPending}
              onBuy={() => buy.mutate(staged)}
              onWear={() => wear.mutate(staged)}
              onRemove={() => remove.mutate(staged)}
            />
          </SwipeSheet>
        ) : (
          <Dialog open={!!staged} onOpenChange={(open) => !open && setOpenSlug(null)}>
            <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto rounded-[28px] border-divider bg-surface p-0 sm:max-w-md">
              <DialogTitle className="sr-only">{staged.name} preview</DialogTitle>
              <ShopDetailBody
                effect={staged}
                avatarSrc={avatarSrc}
                banner={banner}
                profile={profile}
                wornAvatarSlug={worn.data?.avatar_decoration?.slug ?? null}
                wornProfileSlug={worn.data?.profile_effect?.slug ?? null}
                previewMode={previewMode}
                onTogglePreviewMode={() =>
                  setPreviewMode((mode) => (mode === "profile" ? "solo" : "profile"))
                }
                owned={state(staged).owned}
                equipped={state(staged).equipped}
                balance={balance}
                favorite={favorites.has(staged.slug)}
                onToggleFavorite={() => toggleFavorite(staged.slug)}
                signedIn={!!user}
                buying={buy.isPending}
                wearing={wear.isPending}
                removing={remove.isPending}
                onBuy={() => buy.mutate(staged)}
                onWear={() => wear.mutate(staged)}
                onRemove={() => remove.mutate(staged)}
              />
            </DialogContent>
          </Dialog>
        ))}

      {/* Balance sheet: the Orbs wallet moment, in Paws. */}
      <Sheet open={balanceOpen} onOpenChange={setBalanceOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-[28px] border-divider bg-surface pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-xl">Your Paws</SheetTitle>
          </SheetHeader>
          <div className="mt-2 flex items-center gap-3.5">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary/40 to-danger/25 text-primary ring-1 ring-primary/30">
              <PawPrint className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[32px] font-extrabold leading-none tabular-nums text-foreground">
                {formatNumber(balance)}
              </p>
              <p className="mt-1 text-[12px] font-medium text-muted-foreground">
                {owned.data?.length ?? 0} effects owned ·{" "}
                {worn.data?.avatar_decoration ? "decoration worn" : "no decoration worn"}
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <Link
              to="/drops"
              onClick={() => setBalanceOpen(false)}
              className="flex min-h-12 items-center gap-3 rounded-2xl border border-divider bg-foreground/[0.03] px-3.5 text-left transition-colors hover:bg-foreground/[0.06]"
            >
              <Sparkles className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[14px] font-bold text-foreground">
                Earn more Paws
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setBalanceOpen(false)}
              className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-divider bg-foreground/[0.03] px-3.5 text-left transition-colors hover:bg-foreground/[0.06]"
            >
              <PawPrint className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[14px] font-bold text-foreground">
                Spend Paws in the shop
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Discord product detail: glowing stage, price row, gradient unlock pill,
    big Buy button (morphs Buy -> Wear -> Worn), gift button, fine print. */
function ShopDetailBody({
  effect,
  avatarSrc,
  banner,
  profile,
  wornAvatarSlug,
  wornProfileSlug,
  previewMode,
  onTogglePreviewMode,
  owned,
  equipped,
  balance,
  favorite,
  onToggleFavorite,
  signedIn,
  buying,
  wearing,
  removing,
  onBuy,
  onWear,
  onRemove,
}: {
  effect: Effect;
  avatarSrc: string;
  banner: ReturnType<typeof getBanner>;
  profile: ReturnType<typeof useAuth>["profile"];
  wornAvatarSlug: string | null;
  wornProfileSlug: string | null;
  previewMode: "profile" | "solo";
  onTogglePreviewMode: () => void;
  owned: boolean;
  equipped: boolean;
  balance: number;
  favorite: boolean;
  onToggleFavorite: () => void;
  signedIn: boolean;
  buying: boolean;
  wearing: boolean;
  removing: boolean;
  onBuy: () => void;
  onWear: () => void;
  onRemove: () => void;
}) {
  const staged = effect;
  const insufficient = !owned && balance < effect.paw_price;
  return (
    <>
      <div className="relative">
        {previewMode === "profile" ? (
          <PreviewStage
            effect={effect}
            avatarSrc={avatarSrc}
            banner={banner}
            profile={profile}
            wornAvatarSlug={wornAvatarSlug}
            wornProfileSlug={wornProfileSlug}
          />
        ) : (
          <SoloStage effect={effect} avatarSrc={avatarSrc} bannerBackground={banner.background} />
        )}
        <div className="absolute right-3 top-3 z-30 flex gap-2">
          <button
            type="button"
            onClick={onTogglePreviewMode}
            aria-label={
              previewMode === "profile"
                ? "Preview the effect on its own"
                : "Preview it on your profile"
            }
            className="grid h-10 w-10 place-items-center rounded-full bg-black/50 text-white backdrop-blur transition-transform active:scale-90"
          >
            <Eye className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={favorite}
            aria-label={`Wishlist ${effect.name}`}
            className="grid h-10 w-10 place-items-center rounded-full bg-black/50 backdrop-blur transition-transform active:scale-90"
          >
            <Heart
              className={`h-5 w-5 ${favorite ? "fill-danger text-danger" : "text-white"}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 truncate font-display text-[22px] font-extrabold tracking-tight text-foreground">
              {effect.name}
            </h2>
            <span
              className="shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.14em]"
              style={{
                color: RARITY_TINT[effect.rarity],
                borderColor: `color-mix(in srgb, ${RARITY_TINT[effect.rarity]} 45%, transparent)`,
              }}
            >
              {RARITY_LABEL[effect.rarity]}
            </span>
          </div>
          <p className="mt-1 text-[13.5px] leading-5 text-muted-foreground">{effect.description}</p>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[17px] font-extrabold text-foreground">
            {staged.price_cents > 0 ? formatCardPrice(staged.price_cents) : "Free"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[15px] font-extrabold text-danger">
            <PawPrint className="h-4 w-4" aria-hidden="true" />
            {formatNumber(effect.paw_price)}
          </span>
        </div>

        {!owned && (
          <div className="flex items-center justify-between rounded-full border border-primary/30 bg-gradient-to-r from-primary/30 via-primary/10 to-transparent px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-[12px] font-bold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Unlock with Paws today
            </span>
            <span className="flex items-center gap-0.5 text-[12px] font-extrabold text-foreground">
              {formatNumber(effect.paw_price)}
              <ChevronRight className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </span>
          </div>
        )}

        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            {!signedIn ? (
              <Button
                asChild
                className="h-[52px] w-full rounded-2xl text-[15px] font-extrabold shadow-lg shadow-primary/25"
              >
                <Link to="/login">Sign in to unlock</Link>
              </Button>
            ) : equipped ? (
              <Button
                disabled
                className="h-[52px] w-full rounded-2xl text-[15px] font-extrabold opacity-100"
              >
                <Check className="mr-1.5 h-5 w-5" aria-hidden="true" /> Worn on your profile
              </Button>
            ) : owned ? (
              <Button
                onClick={onWear}
                disabled={wearing}
                className="h-[52px] w-full rounded-2xl text-[15px] font-extrabold shadow-lg shadow-primary/25 transition-transform active:scale-[0.98]"
              >
                {wearing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Wearing…
                  </>
                ) : (
                  "Wear on profile"
                )}
              </Button>
            ) : (
              <Button
                onClick={onBuy}
                disabled={buying || insufficient}
                className="h-[52px] w-full rounded-2xl text-[15px] font-extrabold shadow-lg shadow-primary/25 transition-transform active:scale-[0.98]"
              >
                {buying ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Unlocking…
                  </>
                ) : insufficient ? (
                  `Need ${formatNumber(effect.paw_price - balance)} more Paws`
                ) : (
                  `Buy · ${formatNumber(effect.paw_price)} Paws`
                )}
              </Button>
            )}
          </div>
          {!owned && signedIn ? (
            <button
              type="button"
              aria-label={`Gift ${effect.name}`}
              title="Gift"
              onClick={() => toast.info("Gifting isn't live yet — wear it first, gift soon.")}
              className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25 transition-transform active:scale-95"
            >
              <Gift className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {insufficient && signedIn && (
          <Button
            asChild
            variant="outline"
            className="h-11 w-full rounded-2xl border-divider font-bold"
          >
            <Link to="/drops">Earn Paws in Drops</Link>
          </Button>
        )}
        {equipped && (
          <button
            type="button"
            onClick={onRemove}
            disabled={removing}
            className="h-10 w-full text-[13px] font-bold text-danger transition-opacity disabled:opacity-50"
          >
            {removing ? "Removing…" : "Remove from profile"}
          </button>
        )}
        {effect.price_cents > 0 && !owned && (
          <p className="text-center text-[11px] text-muted-foreground">
            Card checkout opens soon — Paws unlock it today.
          </p>
        )}
        <p className="text-center text-[10.5px] leading-relaxed text-muted-foreground">
          By unlocking, you agree to the Effects Terms. This item is a limited license to use it on
          your profile. This is a live preview — nothing is saved until you unlock.
        </p>
      </div>
    </>
  );
}

/** One premium product card (rail or grid), Discord-shop style. */
function ShopCard({
  effect,
  avatarSrc,
  bannerBackground,
  owned,
  equipped,
  favorite,
  onOpen,
  onToggleFavorite,
  rail = false,
}: {
  effect: Effect;
  avatarSrc: string;
  bannerBackground: string;
  owned: boolean;
  equipped: boolean;
  favorite: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
  rail?: boolean;
}) {
  return (
    <div className={`relative ${rail ? "w-[172px] shrink-0 snap-start" : "w-full"}`}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Preview ${effect.name}`}
        className="block w-full overflow-hidden rounded-[22px] border border-divider bg-surface-2 text-left shadow-sm transition-all hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]"
      >
        <EffectThumb effect={effect} avatarSrc={avatarSrc} bannerBackground={bannerBackground} />
        <div className="p-3">
          <p className="truncate text-[13.5px] font-bold text-foreground">{effect.name}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            {equipped ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-extrabold text-primary-foreground">
                <Check className="h-3 w-3" /> Worn
              </span>
            ) : owned ? (
              <span className="rounded-full border border-divider px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                Owned
              </span>
            ) : effect.price_cents > 0 ? (
              <span className="text-[13px] font-extrabold text-foreground">
                {formatCardPrice(effect.price_cents)}
              </span>
            ) : (
              <span />
            )}
            {!owned && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-danger">
                <PawPrint className="h-3 w-3" aria-hidden="true" />
                {formatNumber(effect.paw_price)}
              </span>
            )}
          </div>
        </div>
      </button>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggleFavorite();
        }}
        aria-pressed={favorite}
        aria-label={`Wishlist ${effect.name}`}
        className="absolute right-2 top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/45 backdrop-blur transition-transform active:scale-90"
      >
        <Heart
          className={`h-[18px] w-[18px] ${favorite ? "fill-danger text-danger" : "text-white/85"}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

/** The effect on its own, big: Discord's solo preview (eye toggle). */
function SoloStage({
  effect,
  avatarSrc,
  bannerBackground,
}: {
  effect: Effect;
  avatarSrc: string;
  bannerBackground: string;
}) {
  return (
    <div
      className="relative grid h-[340px] place-items-center overflow-hidden"
      style={{
        background: `radial-gradient(75% 95% at 50% 28%, color-mix(in srgb, ${effect.preview_color} 34%, transparent), var(--surface-2) 74%)`,
      }}
    >
      <span
        aria-hidden="true"
        className="absolute h-56 w-56 rounded-full opacity-60 blur-3xl"
        style={{ background: `color-mix(in srgb, ${effect.preview_color} 45%, transparent)` }}
      />
      {effect.type === "avatar_decoration" ? (
        <span className="relative block h-40 w-40">
          <AvatarDecorationArt slug={effect.slug} className="z-0" />
          <img
            src={avatarSrc}
            alt=""
            aria-hidden="true"
            className="relative z-[1] h-full w-full rounded-full object-cover ring-4 ring-background/40"
          />
        </span>
      ) : (
        <div className="relative h-[190px] w-[300px] overflow-hidden rounded-[22px] border border-divider shadow-2xl">
          <div
            className="absolute inset-x-0 top-0 h-[62%]"
            style={{ background: bannerBackground }}
          />
          <ProfileEffectArt slug={effect.slug} />
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 p-3">
            <img
              src={avatarSrc}
              alt=""
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-background"
            />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-foreground">Your profile</p>
              <p className="truncate text-[10px] text-muted-foreground">@you</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Card art: the decoration around an avatar, or the scene over a mini banner. */
function EffectThumb({
  effect,
  avatarSrc,
  bannerBackground,
}: {
  effect: Effect;
  avatarSrc: string;
  bannerBackground: string;
}) {
  return (
    <div
      className="relative h-[132px] w-full overflow-hidden border-b border-divider"
      style={{
        background: `radial-gradient(85% 110% at 50% 0%, color-mix(in srgb, ${effect.preview_color} 26%, transparent), var(--surface) 72%)`,
      }}
    >
      {effect.type === "avatar_decoration" ? (
        <div className="absolute inset-0 grid place-items-center">
          <span className="relative block h-20 w-20 rounded-full">
            {/* Behind the photo, exactly like the header, so a frame's inner
                edge is masked by the avatar instead of covering the face. */}
            <AvatarDecorationArt slug={effect.slug} animated={false} className="z-0" />
            <img
              src={avatarSrc}
              alt=""
              aria-hidden="true"
              className="relative z-[1] h-full w-full rounded-full object-cover"
            />
          </span>
        </div>
      ) : (
        <>
          <div
            className="absolute inset-x-0 top-0 h-[62%]"
            style={{ background: bannerBackground }}
          />
          <ProfileEffectArt slug={effect.slug} animated={false} />
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 p-3">
            <img
              src={avatarSrc}
              alt=""
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-background"
            />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-foreground">Your profile</p>
              <p className="truncate text-[10px] text-muted-foreground">@you</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** The real profile header, wearing the staged effect, inside the preview sheet. */
function PreviewStage({
  effect,
  avatarSrc,
  banner,
  profile,
  wornAvatarSlug,
  wornProfileSlug,
}: {
  effect: Effect;
  avatarSrc: string;
  banner: ReturnType<typeof getBanner>;
  profile: ReturnType<typeof useAuth>["profile"];
  wornAvatarSlug: string | null;
  wornProfileSlug: string | null;
}) {
  const isAvatar = effect.type === "avatar_decoration";
  const displayName = profile?.display_name || profile?.username || "Your name";
  const username = profile?.username ?? "you";

  return (
    <div
      className="relative overflow-hidden rounded-t-2xl border-b border-divider"
      style={{ background: banner.profileBackground ?? banner.surface }}
    >
      <ProfileHeader
        user={{
          id: profile?.id,
          username,
          displayName,
          avatarUrl: avatarSrc,
          bannerUrl: profile?.banner_url ?? null,
          bannerMode: profile?.banner_mode ?? null,
          bannerGradient: profile?.banner_gradient ?? null,
          updatedAt: profile?.updated_at ?? null,
          accentColor: profile?.accent_color ?? null,
          reducedMotion: Boolean(profile?.reduced_motion),
        }}
        statusEnabled={false}
        compact
        gutter="14px"
        surface={banner.surface}
        avatarDecoration={isAvatar ? effect.slug : wornAvatarSlug}
        profileEffect={isAvatar ? wornProfileSlug : effect.slug}
      />
      <div className="space-y-2 px-3.5 pb-3.5 pt-2.5">
        <p className="line-clamp-2 text-[12.5px] leading-5 text-foreground/80">
          {profile?.bio || "This is how your bio sits under the effect."}
        </p>
        <div className="grid grid-cols-3 divide-x divide-divider rounded-xl border border-divider bg-foreground/[0.03] py-2 text-center">
          {[
            { label: "Posts", value: 128 },
            { label: "Followers", value: 4200 },
            { label: "Following", value: 311 },
          ].map((stat) => (
            <div key={stat.label} className="min-w-0 px-1">
              <p className="truncate font-display text-[13px] font-bold tabular-nums text-foreground">
                {formatNumber(stat.value)}
              </p>
              <p className="mt-0.5 truncate text-[9px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Video effects wash over the whole card, exactly like the full profile. */}
      {isPageProfileEffect(effect.slug) && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
          <ProfileEffectArt slug={effect.slug} once />
        </div>
      )}
    </div>
  );
}
