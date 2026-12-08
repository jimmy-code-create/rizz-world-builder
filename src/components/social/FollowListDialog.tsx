import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Mode = "followers" | "following";

type Row = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

export function FollowListDialog({
  open,
  onOpenChange,
  userId,
  mode,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string;
  mode: Mode;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setLoading(true);
    (async () => {
      const col = mode === "followers" ? "follower_id" : "following_id";
      const filter = mode === "followers" ? "following_id" : "follower_id";
      const { data } = await supabase.from("follows").select(col).eq(filter, userId).limit(500);
      const ids = (data ?? [])
        .map((r) => (r as Record<string, unknown>)[col])
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      if (ids.length === 0) {
        setRows([]);
        setLoading(false);
        return;
      }
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", ids);
      setRows((profs ?? []) as Row[]);
      setLoading(false);
    })();
  }, [open, userId, mode]);

  const visible = query.trim()
    ? rows.filter((row) =>
        `${row.display_name ?? ""} ${row.username}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    : rows;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Full-screen on mobile (Instagram followers/following), a centered
          sheet on desktop. Same data, same close behaviour. */}
      <DialogContent
        hideClose
        className="inset-0 flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-background p-0 sm:inset-auto sm:left-[50%] sm:top-[50%] sm:h-auto sm:max-h-[76dvh] sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border sm:border-divider"
      >
        <div className="relative flex items-center justify-center border-b border-divider px-12 py-3">
          <DialogTitle className="text-[16px] font-bold capitalize text-foreground">
            {mode}
          </DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={`Close ${mode}`}
            className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-foreground transition-colors hover:bg-surface-2 active:bg-surface-3"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 pb-2 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              aria-label={`Search ${mode}`}
              className="h-10 rounded-full border-transparent bg-surface-2 pl-10 pr-4 text-[14px] shadow-none"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(env(safe-area-inset-bottom),1rem)]">
          {loading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
          {!loading && rows.length === 0 && (
            <p className="p-10 text-center text-sm text-muted-foreground">No one yet.</p>
          )}
          {!loading && rows.length > 0 && visible.length === 0 && (
            <p className="p-10 text-center text-sm text-muted-foreground">
              No matches for “{query.trim()}”.
            </p>
          )}
          {visible.map((person) => (
            <Link
              key={person.id}
              to="/u/$username"
              params={{ username: person.username }}
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2 active:bg-surface-3"
            >
              <Avatar className="h-12 w-12 shrink-0">
                <AvatarImage src={person.avatar_url ?? undefined} />
                <AvatarFallback className="bg-surface-2 text-[15px] font-semibold text-foreground">
                  {(person.display_name || person.username).charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-foreground">
                  {person.display_name || person.username}
                </p>
                <p className="truncate text-[13px] text-muted-foreground">@{person.username}</p>
              </div>
            </Link>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
