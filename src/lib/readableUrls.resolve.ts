import type { SupabaseClient } from "@supabase/supabase-js";
import {
  findSlots,
  hasIdSlot,
  hasSlugSlot,
  isUuid,
  replaceSlots,
  type PathSlot,
} from "./readableUrls.logic";

/**
 * Slug ↔ id lookups for the proxy, with a small in-process cache. Slugs never change
 * once set, so caching is safe; a missing slug simply misses (the page then 404s).
 * Every read uses the service-role client passed in by the proxy.
 */

type Entry = { value: string | null; expires: number };
const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 5000;
const cache = new Map<string, Entry>();

function cached(key: string): string | null | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.value;
}

function remember(key: string, value: string | null) {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  // Misses are remembered briefly so a typo cannot hammer the database.
  cache.set(key, { value, expires: Date.now() + (value ? TTL_MS : 30_000) });
}

const ENSURE_RPC: Record<PathSlot["kind"], string> = {
  user: "ensure_user_handle",
  event: "ensure_event_slug",
  track: "ensure_track_slug",
};
const ENSURE_ARG: Record<PathSlot["kind"], string> = {
  user: "p_user_id",
  event: "p_event_id",
  track: "p_track_id",
};

/** Readable value for an id (creates the slug/handle on first use). */
async function slugFor(db: SupabaseClient, kind: PathSlot["kind"], id: string) {
  const key = `id:${kind}:${id}`;
  const hit = cached(key);
  if (hit !== undefined) return hit;
  const { data, error } = await db.rpc(ENSURE_RPC[kind], { [ENSURE_ARG[kind]]: id });
  if (error) return null; // not cached: a failed read should be retried
  const value = typeof data === "string" && data ? data : null;
  remember(key, value);
  if (value) remember(`slug:${kind}:${value}`, id);
  return value;
}

/** Id for a readable value. Tracks are looked up within their event. */
async function idFor(
  db: SupabaseClient,
  kind: PathSlot["kind"],
  slug: string,
  parentEventId?: string,
) {
  const key = kind === "track" ? `slug:track:${parentEventId}:${slug}` : `slug:${kind}:${slug}`;
  const hit = cached(key);
  if (hit !== undefined) return hit;
  let query;
  if (kind === "user") query = db.from("users").select("id").eq("url_handle", slug);
  else if (kind === "event") query = db.from("events").select("id").eq("slug", slug);
  else {
    if (!parentEventId) return null;
    query = db.from("hackathon_tracks").select("id").eq("event_id", parentEventId).eq("slug", slug);
  }
  const { data, error } = await query.maybeSingle();
  if (error) return null;
  const id = data?.id ? String(data.id) : null;
  remember(key, id);
  return id;
}

export type ReadableUrlDecision =
  | { action: "none" }
  /** Show this path instead (old id link). */
  | { action: "redirect"; pathname: string }
  /** Serve the id path behind the readable one the visitor sees. */
  | { action: "rewrite"; pathname: string };

/**
 * What the proxy should do with a path. Id paths → redirect to readable paths (GET only;
 * the caller decides). Readable paths → rewrite to id paths. Mixed paths are first made
 * fully readable. When a lookup fails, the request passes through unchanged.
 */
export async function decideReadableUrl(
  db: SupabaseClient,
  pathname: string,
  opts: { allowRedirect: boolean },
): Promise<ReadableUrlDecision> {
  const slots = findSlots(pathname);
  if (!slots.length) return { action: "none" };

  if (hasIdSlot(slots) && opts.allowRedirect) {
    const values = new Map<number, string>();
    for (const slot of slots) {
      if (!isUuid(slot.value)) continue;
      const slug = await slugFor(db, slot.kind, slot.value);
      if (!slug) return { action: "none" };
      values.set(slot.index, slug);
    }
    const next = replaceSlots(pathname, values);
    return next === pathname ? { action: "none" } : { action: "redirect", pathname: next };
  }

  // /e/{slug} is a short alias: send visitors to the full readable /events/{slug}.
  if (pathname.startsWith("/e/") && opts.allowRedirect) {
    return { action: "redirect", pathname: replaceSlots(pathname, new Map()) };
  }

  if (hasSlugSlot(slots)) {
    const ids = new Map<number, string>();
    for (const slot of slots) {
      if (isUuid(slot.value)) {
        ids.set(slot.index, slot.value);
        continue;
      }
      const parent = slot.parentIndex != null ? ids.get(slot.parentIndex) : undefined;
      const id = await idFor(db, slot.kind, slot.value, parent);
      if (!id) return { action: "none" };
      ids.set(slot.index, id);
    }
    const internal = replaceSlots(pathname, ids);
    return internal === pathname ? { action: "none" } : { action: "rewrite", pathname: internal };
  }

  return { action: "none" };
}

/** Test hook. */
export function clearReadableUrlCache() {
  cache.clear();
}
