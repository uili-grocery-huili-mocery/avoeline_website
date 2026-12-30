import "server-only";

import { createHash } from "node:crypto";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { VIEW_WINDOW_SECONDS } from "@/src/lib/pageViews.logic";
import { rateLimit } from "@/src/lib/rateLimit";

/**
 * Count one public page view, at most once per visitor per event every 30 minutes.
 * The visitor key is a hash held only in memory for the window; nothing is stored about
 * the visitor and no cookie is set. Never throws.
 */
export async function countEventView(
  eventId: string,
  visitor: { ip: string | null; userAgent: string | null },
): Promise<void> {
  if (!eventId) return;
  const key = createHash("sha256")
    .update(`${eventId}|${visitor.ip ?? ""}|${visitor.userAgent ?? ""}`)
    .digest("hex")
    .slice(0, 32);
  if (!rateLimit(`event-view:${key}`, 1, VIEW_WINDOW_SECONDS).ok) return;
  const { error } = await supabaseAdmin.rpc("increment_event_views", { p_event_id: eventId });
  if (error) logger.warn("[pageViews] increment", { err: error.message });
}

/** How many counted views the public event page has had. */
export async function eventPageViews(eventId: string): Promise<number> {
  const { data } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("views")
    .eq("id", eventId)
    .maybeSingle();
  return Number(data?.views ?? 0);
}
