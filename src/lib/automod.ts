import { supabase } from "@/integrations/supabase/client";

/**
 * Nudges the AutoMod queue.
 *
 * Removals are delayed a few seconds on purpose (a post goes up, then the
 * queue takes it down), and the database schedules the sweep itself. This call
 * only makes the window snappier while the app is open; if the RPC is missing
 * or the user is offline the cron job still does the work.
 */
export async function sweepAutomod() {
  try {
    await (supabase.rpc as unknown as (name: string) => Promise<unknown>)(
      "process_automod_queue",
    );
  } catch {
    // Silent: moderation must never break the feed it is cleaning.
  }
}
