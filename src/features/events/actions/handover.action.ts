"use server";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { AuthService } from "@/src/features/auth/server";
import { paidForEvent } from "@/src/features/plans/server";
import { rateLimit } from "@/src/lib/rateLimit";
import { isUuid } from "@/src/lib/readableUrls.logic";
import { createHandoverPack } from "../handover.service";

export type HandoverResult =
  { ok: true; url: string; expiresAt: string } | { ok: false; error: string };

/**
 * F10: make a 24-hour handover pack link. Owner of the workspace only (not staff), and an
 * Event Pass, Pro or Campus feature.
 */
export async function makeHandoverPack(
  _prev: unknown,
  formData: FormData,
): Promise<HandoverResult> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  if (!isUuid(eventId)) return { ok: false, error: "Missing event." };
  const user = await AuthService.getCurrentUser();
  if (!user) return { ok: false, error: "Sign in first." };
  const { data: ev } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev || String(ev.organizer_id) !== user.userId) {
    return { ok: false, error: "Only the owner of this workspace can make a handover pack." };
  }
  if (!(await paidForEvent(user.userId, eventId))) {
    return { ok: false, error: "The handover pack comes with Event Pass, Pro and Campus." };
  }
  if (!rateLimit(`handover:${eventId}`, 5, 600).ok)
    return { ok: false, error: "Too many packs — wait a few minutes." };
  const { token, expiresAt } = await createHandoverPack({
    eventId,
    organizerId: user.userId,
    notes: String(formData.get("notes") ?? ""),
  });
  return { ok: true, url: `/handover/${token}`, expiresAt };
}
