import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  Megaphone,
  Mic,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RealmPageShell } from "@/components/realms/RealmPageShell";
import { DEFAULT_REALM_ACCENT, createRealmSecure } from "@/lib/realms";
import { updateRealmDetails } from "@/lib/realms.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { toast } from "@/lib/toast";
import { goRealmPage } from "@/lib/realm-page-transition";

export const Route = createFileRoute("/_app/realms_/new")({
  head: () => ({ meta: [{ title: "Create a realm · RIZZ" }] }),
  component: CreateRealmPage,
});

const KIND_ICON = { text: Hash, announcement: Megaphone, voice: Mic };

/**
 * Create a realm — its own screen at /realms/new.
 *
 * The fields and the create/upload sequence are exactly the ones the old
 * bottom sheet used; only the shell changed, so the phone back button returns
 * to the rooms list instead of leaving the app.
 */
function CreateRealmPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();

  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [kind, setKind] = useState<"text" | "announcement" | "voice">("text");
  const [accent, setAccent] = useState(DEFAULT_REALM_ACCENT);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(true);
  const [creating, setCreating] = useState(false);

  const pickIcon = (file?: File) => {
    if (iconPreview) URL.revokeObjectURL(iconPreview);
    if (!file) {
      setIconFile(null);
      setIconPreview(null);
      return;
    }
    setIconFile(file);
    setIconPreview(URL.createObjectURL(file));
  };

  const create = async () => {
    if (!user || !name.trim()) return;
    if (
      iconFile &&
      (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(iconFile.type) ||
        iconFile.size > 5 * 1024 * 1024)
    ) {
      toast.error("Choose a PNG, JPG, WebP, or GIF under 5 MB");
      return;
    }
    setCreating(true);
    try {
      const realm = await createRealmSecure({
        name: name.trim(),
        topic: topic.trim() || undefined,
        kind,
        accent_color: accent,
        is_public: isPublic,
      });

      let iconUrl: string | null = null;
      if (iconFile) {
        const extension = (
          {
            "image/png": "png",
            "image/jpeg": "jpg",
            "image/webp": "webp",
            "image/gif": "gif",
          } as const
        )[iconFile.type as "image/png" | "image/jpeg" | "image/webp" | "image/gif"];
        const path = `${user.id}/realm-icons/${realm.id}.${extension}`;
        try {
          const { error: uploadError } = await supabase.storage
            .from("avatars")
            .upload(path, iconFile, {
              contentType: iconFile.type,
              upsert: true,
            });
          if (uploadError) throw uploadError;
          iconUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
        } catch (iconError) {
          toast.error(
            `Realm created, but its icon couldn't be saved: ${iconError instanceof Error ? iconError.message : "upload failed"}`,
          );
        }
      }

      if (iconUrl) {
        try {
          await updateRealmDetails({
            realmId: realm.id,
            name: name.trim(),
            description: topic.trim() || null,
            iconUrl: iconUrl ?? undefined,
          });
        } catch (detailsError) {
          toast.error(
            `Realm created, but its look couldn't be saved: ${detailsError instanceof Error ? detailsError.message : "update failed"}`,
          );
        }
      }

      toast.success("Realm created");
      qc.invalidateQueries({ queryKey: ["realms"] });
      qc.invalidateQueries({ queryKey: ["my-realms", user.id] });
      goRealmPage(() => nav({ to: "/r/$slug", params: { slug: realm.slug } }));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the realm");
    } finally {
      setCreating(false);
    }
  };

  return (
    <RealmPageShell title="Create a realm" subtitle="A room for your people" backTo="/realms">
      <div className="grid grid-cols-1 gap-3">
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-primary/25 bg-primary/[0.06] p-3 transition-colors hover:bg-primary/[0.1]">
          <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl border border-primary/20 bg-primary/10">
            {iconPreview ? (
              <img
                src={iconPreview}
                alt="Realm icon preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImagePlus className="h-5 w-5 text-primary" />
            )}
          </div>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Realm icon</span>
            <span className="block text-xs text-muted-foreground">
              GIF, PNG, JPG, or WebP · up to 5 MB
            </span>
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label="Upload realm icon"
            className="sr-only"
            onChange={(event) => pickIcon(event.target.files?.[0])}
          />
        </label>

        <Input
          placeholder="Realm name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          className="h-12 rounded-2xl border-divider bg-foreground/[0.045]"
        />
        <Textarea
          placeholder="Description — what is this realm about? (optional)"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={160}
          className="min-h-20 rounded-2xl border-divider bg-foreground/[0.045]"
        />
        <div className="flex gap-2">
          {(["text", "announcement", "voice"] as const).map((k) => {
            const Icon = KIND_ICON[k];
            return (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                aria-pressed={kind === k}
                className={`flex-1 rounded-2xl border p-3 transition-all min-h-11 ${
                  kind === k
                    ? "border-primary bg-primary/10"
                    : "border-divider bg-foreground/[0.035]"
                }`}
              >
                <Icon className="h-4 w-4 mx-auto mb-1" />
                <span className="text-xs capitalize">{k}</span>
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setIsPublic(true)}
            aria-pressed={isPublic}
            className={`flex-1 flex items-center justify-center gap-2 rounded-2xl border p-3 transition-all min-h-11 ${
              isPublic ? "border-primary bg-primary/10" : "border-divider bg-foreground/[0.035]"
            }`}
          >
            <Globe className="h-4 w-4" />
            <span className="text-xs">Public</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPublic(false)}
            aria-pressed={!isPublic}
            className={`flex-1 flex items-center justify-center gap-2 rounded-2xl border p-3 transition-all min-h-11 ${
              !isPublic ? "border-primary bg-primary/10" : "border-divider bg-foreground/[0.035]"
            }`}
          >
            <Lock className="h-4 w-4" />
            <span className="text-xs">Private (invite-only)</span>
          </button>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-muted-foreground" htmlFor="realm-accent">
            Accent
          </label>
          <input
            id="realm-accent"
            type="color"
            value={accent}
            onChange={(e) => setAccent(e.target.value)}
            className="h-11 w-14 rounded-md bg-transparent border border-divider"
          />
        </div>
        <Button
          onClick={() => void create()}
          disabled={creating || !name.trim()}
          className="h-12 w-full rounded-2xl border-0 bg-primary font-bold text-primary-contrast shadow-md"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create realm"}
        </Button>
      </div>
    </RealmPageShell>
  );
}
