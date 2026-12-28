import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { hasEventModuleAccess } from "@/src/features/permissions/server";
import { eventIsLiveNow } from "./liveEvent.logic";

/** Shown to participants when the organizer's Hackathon module has lapsed (read-only). */
export const HACKATHON_READ_ONLY_MESSAGE =
  "This competition is read-only right now, so changes can't be saved. Contact the organizer.";

/**
 * S4 · Participant writes (teams, task starts, hints, flags, submissions) need the
 * event organizer's Hackathon module fully on. While it is lapsed/read-only the
 * portal still shows everything, but nothing new can be saved.
 */
export async function hackathonWritable(eventId: string): Promise<boolean> {
  if (!eventId) return false;
  const { data } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("organizer_id, start_date, end_date, timezone")
    .eq("id", eventId)
    .maybeSingle();
  const organizerId = String(data?.organizer_id || "");
  if (!organizerId) return false;
  // Doc 30 §4.5: a plan or pass that ends during a live event never breaks it — the
  // competition keeps accepting work until the event is over.
  if (eventIsLiveNow(data?.start_date, data?.end_date, data?.timezone)) return true;
  // An active Event Pass on this event unlocks hackathon tools too (doc 30 §5).
  return hasEventModuleAccess(organizerId, eventId, "hackathon_ops");
}
