import "server-only";

import { supabaseAdmin } from "@/data/supabase";
import { isUuid } from "./readableUrls.logic";

/**
 * Readable public paths for links we hand out (canonical URLs, share buttons, emails).
 * Old id links still work (the proxy redirects them); this just avoids the extra hop and
 * keeps database ids out of what people copy and paste. Falls back to the id on failure.
 */
const memo = new Map<string, string>();

async function ensure(fn: string, arg: string, id: string): Promise<string> {
  const key = `${fn}:${id}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const { data, error } = await supabaseAdmin.rpc(fn as never, { [arg]: id } as never);
  const slug = !error && typeof data === "string" && data ? data : id;
  if (slug !== id) memo.set(key, slug);
  return slug;
}

export function eventSlug(eventId: string): Promise<string> {
  return isUuid(eventId)
    ? ensure("ensure_event_slug", "p_event_id", eventId)
    : Promise.resolve(eventId);
}

export function trackSlug(trackId: string): Promise<string> {
  return isUuid(trackId)
    ? ensure("ensure_track_slug", "p_track_id", trackId)
    : Promise.resolve(trackId);
}

export function userHandle(userId: string): Promise<string> {
  return isUuid(userId)
    ? ensure("ensure_user_handle", "p_user_id", userId)
    : Promise.resolve(userId);
}

/** "/events/{slug}{suffix}", e.g. eventPath(id, "/ticket/" + regId). */
export async function eventPath(eventId: string, suffix = ""): Promise<string> {
  return `/events/${await eventSlug(eventId)}${suffix}`;
}

/** "/organizer/{handle}{suffix}". */
export async function organizerPath(organizerId: string, suffix = ""): Promise<string> {
  return `/organizer/${await userHandle(organizerId)}${suffix}`;
}
