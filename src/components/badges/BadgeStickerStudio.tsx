import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Download, Share2, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/Badge";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { loadBadgeSymbolImage, shareBadgePng } from "@/lib/badge-share";

export type StickerBadgeOption = {
  slug: string;
  name: string;
  /** Sprite symbol in /badges/badges.svg. */
  symbol: string;
  glow: string;
  tier: string;
  owned?: boolean;
};

const MASCOTS = [
  { id: "happy", label: "Happy", src: "/emoji/rizz/101448-002-cathappy.png" },
  { id: "clap", label: "Clap", src: "/emoji/rizz/839601-002-catclap.png" },
  { id: "surprise", label: "Wow", src: "/emoji/rizz/825154-002-catsurprise.png" },
  { id: "sleepy", label: "Sleepy", src: "/emoji/rizz/311127-002-catsleepy.png" },
  { id: "coach", label: "Coach", src: "/rizz-coach-cat.png" },
  { id: "peek", label: "Peek", src: "/cats/peek.svg" },
] as const;

type BgStyle = "transparent" | "cream" | "dark" | "grape" | "sky";

const BG_PRESETS: Record<
  Exclude<BgStyle, "transparent">,
  { label: string; from: string; to: string; ink: string; dark: boolean }
> = {
  cream: { label: "Cream", from: "#F8F4E9", to: "#EFE6CF", ink: "#1B1D24", dark: false },
  dark: { label: "Midnight", from: "#1B1F28", to: "#0D0F13", ink: "#F4F3EE", dark: true },
  grape: { label: "Grape", from: "#3B1B63", to: "#1D0B38", ink: "#F6EFFF", dark: true },
  sky: { label: "Sky", from: "#E3F4FF", to: "#BEE4FF", ink: "#0B2A44", dark: false },
};

const SIZE = 1080;
const DISPLAY = '"Bricolage Grotesque", sans-serif';
const SANS = '"Instrument Sans", sans-serif';

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadCached(src: string): Promise<HTMLImageElement> {
  const hit = imageCache.get(src);
  if (hit) return hit;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
  imageCache.set(src, promise);
  promise.catch(() => imageCache.delete(src));
  return promise;
}

function loadBadgeCached(symbol: string): Promise<HTMLImageElement> {
  const key = `badge:${symbol}`;
  const hit = imageCache.get(key);
  if (hit) return hit;
  const promise = loadBadgeSymbolImage(symbol);
  imageCache.set(key, promise);
  promise.catch(() => imageCache.delete(key));
  return promise;
}

/** Deterministic wobbly blob (die-cut sticker silhouette) around a centre. */
function blobPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  seed: string,
) {
  let hash = 7;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const rand = () => {
    hash = (hash * 1103515245 + 12345) >>> 0;
    return (hash % 1000) / 1000;
  };
  const points: Array<[number, number]> = [];
  const steps = 10;
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const r = radius * (0.93 + rand() * 0.09);
    points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  ctx.beginPath();
  for (let i = 0; i < steps; i += 1) {
    const [x, y] = points[i]!;
    const [nx, ny] = points[(i + 1) % steps]!;
    const [px, py] = points[(i - 1 + steps) % steps]!;
    const mx = (x + nx) / 2 + (x - px) * 0.08;
    const my = (y + ny) / 2 + (y - py) * 0.08;
    if (i === 0) ctx.moveTo((px + x) / 2, (py + y) / 2);
    ctx.quadraticCurveTo(x, y, mx, my);
  }
  ctx.closePath();
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.32;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  rotate = 0,
) {
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/**
 * Badge sticker studio: mascot + badge + a cute name + the RIZZ logo,
 * drawn to canvas as a transparent die-cut sticker PNG that can be
 * shared straight into chats or downloaded for sticker packs.
 */
export function BadgeStickerStudio({
  open,
  onOpenChange,
  badges,
  initialSlug,
  displayName,
  username,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  badges: StickerBadgeOption[];
  initialSlug?: string | null;
  displayName?: string | null;
  username?: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [slug, setSlug] = useState<string>("");
  const [cuteName, setCuteName] = useState("");
  const [mascotIdx, setMascotIdx] = useState(0);
  const [bgStyle, setBgStyle] = useState<BgStyle>("transparent");
  const [showHandle, setShowHandle] = useState(true);
  const [busy, setBusy] = useState(false);

  const selected = badges.find((b) => b.slug === slug) ?? badges[0] ?? null;
  const mascot = MASCOTS[mascotIdx] ?? MASCOTS[0]!;

  // Opening seeds the picker from the requested badge, else first owned.
  useEffect(() => {
    if (!open || !badges.length) return;
    const seed =
      badges.find((b) => b.slug === initialSlug) ??
      badges.find((b) => b.owned) ??
      badges[0]!;
    setSlug(seed.slug);
    setCuteName(seed.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSlug]);

  const draw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !selected) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    try {
      await document.fonts.ready;
    } catch {
      /* fall back to loaded fonts */
    }
    let badgeImg: HTMLImageElement | null = null;
    let mascotImg: HTMLImageElement | null = null;
    let logoImg: HTMLImageElement | null = null;
    try {
      badgeImg = await loadBadgeCached(selected.symbol);
    } catch {
      badgeImg = null;
    }
    try {
      mascotImg = await loadCached(mascot.src);
    } catch {
      mascotImg = null;
    }
    try {
      logoImg = await loadCached("/brand/rizz-cat-logo.svg");
    } catch {
      logoImg = null;
    }

    ctx.clearRect(0, 0, SIZE, SIZE);
    const isTransparent = bgStyle === "transparent";
    const preset = isTransparent ? BG_PRESETS.cream : BG_PRESETS[bgStyle];
    const ink = isTransparent ? "#17191F" : preset.ink;
    const glow = selected.glow && selected.glow !== "#F2F2F2" ? selected.glow : "#C6FF1A";

    // Die-cut silhouette: white sticker body with a soft shadow.
    ctx.save();
    if (!isTransparent) {
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 42;
      ctx.shadowOffsetY = 18;
    }
    blobPath(ctx, SIZE / 2, 505, 462, selected.slug);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();

    // Inner field.
    ctx.save();
    blobPath(ctx, SIZE / 2, 505, 462 * 0.9, selected.slug);
    ctx.clip();
    if (!isTransparent) {
      const grad = ctx.createLinearGradient(0, 60, SIZE, SIZE - 80);
      grad.addColorStop(0, preset.from);
      grad.addColorStop(1, preset.to);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    // Tier glow wash behind the badge corner.
    const wash = ctx.createRadialGradient(790, 640, 20, 790, 640, 330);
    wash.addColorStop(0, `${glow}59`);
    wash.addColorStop(1, `${glow}00`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, SIZE, SIZE);
    // Confetti dots + sparkles.
    const dotColors = [glow, "#FFFFFF", "#FF8A00", "#FF2E7E"];
    let seed = 11;
    for (const ch of selected.slug) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    for (let i = 0; i < 26; i += 1) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      const x = 130 + (seed % 820);
      seed = (seed * 1103515245 + 12345) >>> 0;
      const y = 110 + (seed % 780);
      ctx.globalAlpha = isTransparent ? 0.9 : 0.75;
      ctx.fillStyle = dotColors[i % dotColors.length]!;
      ctx.beginPath();
      ctx.arc(x, y, i % 5 === 0 ? 11 : 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawSparkle(ctx, 205, 225, 34, glow);
    drawSparkle(ctx, 885, 300, 26, "#FFB020");
    drawSparkle(ctx, 270, 700, 22, "#FF2E7E");
    ctx.restore();

    // Mascot, tipped like a sticker being slapped on.
    if (mascotImg) drawImageContain(ctx, mascotImg, 500, 465, 560, 560, -0.04);

    // The badge itself, pinned over the mascot's corner on a white disc.
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    ctx.beginPath();
    ctx.arc(798, 652, 152, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(798, 652, 152, 0, Math.PI * 2);
    ctx.strokeStyle = `${glow}88`;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
    if (badgeImg) drawImageContain(ctx, badgeImg, 798, 652, 238, 238, 0.1);

    // Cute name: fat sticker lettering with a contrasting outline.
    const name = (cuteName.trim() || selected.name).slice(0, 24);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let fontSize = 104;
    ctx.font = `800 ${fontSize}px ${DISPLAY}`;
    while (ctx.measureText(name).width > 880 && fontSize > 44) {
      fontSize -= 6;
      ctx.font = `800 ${fontSize}px ${DISPLAY}`;
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = preset.dark && !isTransparent ? "#0D0F13" : "#FFFFFF";
    ctx.lineWidth = 26;
    ctx.strokeText(name, SIZE / 2, 922);
    ctx.fillStyle = ink;
    ctx.fillText(name, SIZE / 2, 922);
    ctx.restore();

    // Logo + handle row.
    const handle = username ? `@${username}` : null;
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `700 40px ${SANS}`;
    const handleText = showHandle && handle ? handle : "";
    const logoW = logoImg ? 150 : 0;
    const gap = logoImg ? 18 : 0;
    const wordW = ctx.measureText("RIZZ").width;
    const handleW = handleText ? ctx.measureText(handleText).width + 22 : 0;
    let x = SIZE / 2 - (logoW + gap + wordW + handleW) / 2;
    const y = 1002;
    if (logoImg) {
      drawImageContain(ctx, logoImg, x + logoW / 2, y, logoW, 52);
      x += logoW + gap;
    }
    ctx.textAlign = "left";
    ctx.font = `800 42px ${DISPLAY}`;
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.92;
    ctx.fillText("RIZZ", x, y);
    x += ctx.measureText("RIZZ").width;
    if (handleText) {
      ctx.font = `700 40px ${SANS}`;
      ctx.globalAlpha = 0.72;
      ctx.fillText(handleText, x + 22, y + 2);
    }
    ctx.restore();
  }, [selected, mascot, bgStyle, cuteName, showHandle, username]);

  useEffect(() => {
    if (!open) return;
    void draw();
  }, [open, draw]);

  const toPngBlob = () =>
    new Promise<Blob | null>((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) return resolve(null);
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });

  const handleShare = async () => {
    if (busy || !selected) return;
    setBusy(true);
    try {
      // Fresh draw at full size so the export never depends on preview timing.
      await draw();
      const blob = await toPngBlob();
      if (!blob) throw new Error("Couldn't render the sticker");
      const result = await shareBadgePng(blob, `rizz-badge-sticker-${selected.slug}.png`);
      toast.success(result === "shared" ? "Sticker shared" : "Sticker downloaded");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error(error instanceof Error ? error.message : "Couldn't make the sticker");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    if (busy || !selected) return;
    setBusy(true);
    try {
      await draw();
      const blob = await toPngBlob();
      if (!blob) throw new Error("Couldn't render the sticker");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `rizz-badge-sticker-${selected.slug}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("Sticker downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the sticker");
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create a badge sticker"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="relative max-h-[94dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[28px] border-x border-t border-divider bg-[#0d0f13] px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3 shadow-2xl sm:rounded-[28px] sm:border"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-foreground/25" />
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Close sticker studio"
          className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>

        <h3 className="pt-3 text-center font-display text-[20px] font-extrabold text-foreground">
          Badge sticker
        </h3>
        <p className="mt-1 text-center text-[12.5px] text-muted-foreground">
          Mascot + your badge + a cute name. Share it anywhere.
        </p>

        <div
          className={cn(
            "mx-auto mt-4 w-full max-w-[320px] rounded-[24px]",
            bgStyle === "transparent" &&
              "[background-image:repeating-conic-gradient(#3a3f4a_0%_25%,#23272f_0%_50%)] [background-size:22px_22px]",
          )}
        >
          <canvas ref={canvasRef} width={SIZE} height={SIZE} className="aspect-square w-full" />
        </div>

        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Badge
        </p>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {badges.map((badge) => {
            const active = selected?.slug === badge.slug;
            return (
              <button
                key={badge.slug}
                type="button"
                onClick={() => {
                  setSlug(badge.slug);
                  setCuteName(badge.name);
                }}
                aria-pressed={active}
                className={cn(
                  "flex w-[68px] shrink-0 flex-col items-center gap-1 rounded-2xl border p-2 transition-all active:scale-95",
                  active
                    ? "border-primary/60 bg-primary/10"
                    : "border-divider bg-foreground/[0.03] hover:bg-foreground/[0.06]",
                )}
              >
                <span className="relative">
                  <Badge slug={badge.symbol} size={36} locked={!badge.owned} title={badge.name} />
                  {badge.owned && (
                    <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-center text-[9.5px] font-semibold leading-tight text-foreground/80">
                  {badge.name}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Cute name
        </p>
        <Input
          value={cuteName}
          onChange={(event) => setCuteName(event.target.value.slice(0, 24))}
          placeholder="e.g. Legend Kitty"
          className="mt-2 h-11 rounded-xl border-divider bg-surface-2 text-[14px] font-semibold"
          aria-label="Cute name for the sticker"
        />

        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Mascot
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MASCOTS.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMascotIdx(i)}
              aria-pressed={mascotIdx === i}
              aria-label={`${m.label} mascot`}
              className={cn(
                "grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border bg-white/[0.06] transition-all active:scale-95",
                mascotIdx === i
                  ? "border-primary/60 ring-2 ring-primary/40"
                  : "border-divider hover:bg-white/10",
              )}
            >
              <img src={m.src} alt="" className="h-10 w-10 object-contain" loading="lazy" />
            </button>
          ))}
        </div>

        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Background
        </p>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setBgStyle("transparent")}
            aria-pressed={bgStyle === "transparent"}
            aria-label="Transparent sticker background"
            className={cn(
              "h-9 w-9 rounded-full border border-divider [background-image:repeating-conic-gradient(#8b93a3_0%_25%,#4b5160_0%_50%)] [background-size:12px_12px] transition-transform active:scale-90",
              bgStyle === "transparent" && "ring-2 ring-primary ring-offset-2 ring-offset-[#0d0f13]",
            )}
          />
          {(Object.keys(BG_PRESETS) as Array<keyof typeof BG_PRESETS>).map((key) => {
            const preset = BG_PRESETS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setBgStyle(key)}
                aria-pressed={bgStyle === key}
                aria-label={`${preset.label} background`}
                className={cn(
                  "h-9 w-9 rounded-full border border-divider transition-transform active:scale-90",
                  bgStyle === key && "ring-2 ring-primary ring-offset-2 ring-offset-[#0d0f13]",
                )}
                style={{ background: `linear-gradient(140deg, ${preset.from}, ${preset.to})` }}
              />
            );
          })}
          <span className="ml-1 text-[11px] text-muted-foreground">
            {bgStyle === "transparent" ? "Die-cut sticker" : BG_PRESETS[bgStyle].label}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={showHandle}
          onClick={() => setShowHandle((v) => !v)}
          className="mt-4 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-divider px-3 text-left"
        >
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-[13px] font-semibold text-foreground">
            Show my handle
          </span>
          <span
            className={cn(
              "relative h-6 w-10 shrink-0 rounded-full transition-colors",
              showHandle ? "bg-primary" : "bg-foreground/15",
            )}
            aria-hidden="true"
          >
            <span
              className={cn(
                "absolute top-1 h-4 w-4 rounded-full bg-background transition-transform",
                showHandle ? "translate-x-5" : "translate-x-1",
              )}
            />
          </span>
        </button>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={busy}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-divider text-[14px] font-bold text-foreground transition-all hover:bg-foreground/[0.05] active:scale-[0.99] disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={busy}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-primary text-[14px] font-extrabold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            {busy ? "Making…" : "Share sticker"}
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          {displayName ? `Made for ${displayName} · ` : ""}Transparent PNG drops straight into
          WhatsApp/Telegram sticker packs.
        </p>
      </div>
    </div>
  );
}
