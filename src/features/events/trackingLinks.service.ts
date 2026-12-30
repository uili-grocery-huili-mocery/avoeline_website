import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { parseRefCode } from "@/src/lib/trackingLinks.logic";

export type TrackingLinkRow = {
  id: string;
  code: string;
  label: string;
  clicks: number;
  signups: number;
  paidSignups: number;
  createdAt: string;
};

/** Count one visit through ?ref=code (unknown codes are ignored). Never throws. */
export async function countTrackingClick(eventId: string, raw: unknown): Promise<void> {
  const code = parseRefCode(raw);
  if (!code || !eventId) return;
  const { error } = await supabaseAdmin.rpc("track_link_click", {
    p_event_id: eventId,
    p_code: code,
  });
  if (error) logger.warn("[trackingLinks] click", { err: error.message });
}

/** The ref code to save on a registration, only if it is a real link of this event. */
export async function validRefFor(eventId: string, raw: unknown): Promise<string | null> {
  const code = parseRefCode(raw);
  if (!code) return null;
  const { data } = await supabaseAdmin
    .from(TABLES.TRACKING_LINKS)
    .select("code")
    .eq("event_id", eventId)
    .eq("code", code)
    .maybeSingle();
  return data?.code ? String(data.code) : null;
}

/** Links of an event with clicks, sign-ups and paid sign-ups (counts only). */
export async function listTrackingLinks(eventId: string): Promise<TrackingLinkRow[]> {
  const [{ data: links, error }, { data: regs }] = await Promise.all([
    supabaseAdmin
      .from(TABLES.TRACKING_LINKS)
      .select("id, code, label, clicks, created_at")
      .eq("event_id", eventId)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("ref_code, status, payment_status, final_price")
      .eq("event_id", eventId)
      .not("ref_code", "is", null)
      .limit(20000),
  ]);
  if (error) throw new Error(error.message);
  const tally = new Map<string, { signups: number; paid: number }>();
  for (const r of regs ?? []) {
    if (["cancelled", "waitlisted"].includes(String(r.status))) continue;
    const t = tally.get(String(r.ref_code)) ?? { signups: 0, paid: 0 };
    t.signups += 1;
    if (Number(r.final_price ?? 0) > 0 && r.payment_status === "paid") t.paid += 1;
    tally.set(String(r.ref_code), t);
  }
  return (links ?? []).map((l) => ({
    id: String(l.id),
    code: String(l.code),
    label: String(l.label || ""),
    clicks: Number(l.clicks ?? 0),
    signups: tally.get(String(l.code))?.signups ?? 0,
    paidSignups: tally.get(String(l.code))?.paid ?? 0,
    createdAt: String(l.created_at),
  }));
}
