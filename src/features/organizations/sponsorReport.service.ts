import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb } from "@/data/statusMaps";
import { holdsPlace } from "@/src/lib/attendance.logic";
import {
  parseBenefits,
  pickReportPhotos,
  type SponsorReportFacts,
} from "@/src/lib/sponsorReport.logic";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export type SponsorReportLink = {
  id: string;
  sponsorId: string;
  enabled: boolean;
  expiresAt: string;
  createdAt: string;
};

/** Links that are on and not expired. */
export async function listSponsorReportLinks(eventId: string): Promise<SponsorReportLink[]> {
  const { data } = await supabaseAdmin
    .from(TABLES.SPONSOR_REPORT_LINKS)
    .select("id, sponsor_id, enabled, expires_at, created_at")
    .eq("event_id", eventId)
    .eq("enabled", true)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  return (data ?? []).map((l) => ({
    id: String(l.id),
    sponsorId: String(l.sponsor_id),
    enabled: Boolean(l.enabled),
    expiresAt: String(l.expires_at),
    createdAt: String(l.created_at),
  }));
}

/** A new private link (token returned once, stored hashed). Older links of this sponsor turn off. */
export async function createSponsorReportLink(input: {
  eventId: string;
  sponsorId: string;
  photos: string[];
  createdBy: string | null;
}): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await supabaseAdmin
    .from(TABLES.SPONSOR_REPORT_LINKS)
    .update({ enabled: false })
    .eq("event_id", input.eventId)
    .eq("sponsor_id", input.sponsorId);
  const { error } = await supabaseAdmin.from(TABLES.SPONSOR_REPORT_LINKS).insert({
    event_id: input.eventId,
    sponsor_id: input.sponsorId,
    token_hash: sha256(token),
    photos: input.photos,
    created_by: input.createdBy,
  });
  if (error) throw new Error(error.message);
  return token;
}

export async function setSponsorReportLinkEnabled(
  eventId: string,
  linkId: string,
  enabled: boolean,
): Promise<void> {
  await supabaseAdmin
    .from(TABLES.SPONSOR_REPORT_LINKS)
    .update({ enabled })
    .eq("id", linkId)
    .eq("event_id", eventId);
}

export type SponsorReport = SponsorReportFacts & {
  sponsorName: string;
  sponsorTier: string;
  eventTitle: string;
  eventDates: string;
  venue: string;
  photos: string[];
};

/** The report behind a token: only while the link is on and not expired. Counts only. */
export async function sponsorReportByToken(token: string): Promise<SponsorReport | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const { data: link } = await supabaseAdmin
    .from(TABLES.SPONSOR_REPORT_LINKS)
    .select("id, event_id, sponsor_id, photos, enabled, expires_at")
    .eq("token_hash", sha256(token))
    .eq("enabled", true)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!link) return null;
  const eventId = String(link.event_id);
  const [sponsor, ev, regs, links] = await Promise.all([
    supabaseAdmin
      .from(TABLES.EVENT_SPONSORS_PARTNERS)
      .select("name, tier, benefits")
      .eq("id", link.sponsor_id)
      .eq("event_id", eventId)
      .maybeSingle(),
    supabaseAdmin
      .from(TABLES.EVENTS)
      .select("title, start_date, end_date, venue_name, city, views, gallery_images")
      .eq("id", eventId)
      .maybeSingle(),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("status, checked_in")
      .eq("event_id", eventId)
      .limit(20000),
    supabaseAdmin.from(TABLES.TRACKING_LINKS).select("clicks").eq("event_id", eventId),
  ]);
  if (!sponsor.data || !ev.data) return null;
  await supabaseAdmin
    .from(TABLES.SPONSOR_REPORT_LINKS)
    .update({ last_viewed_at: new Date().toISOString() })
    .eq("id", link.id);

  let signups = 0;
  let checkedIn = 0;
  for (const r of regs.data ?? []) {
    if (!holdsPlace(regStatusFromDb(String(r.status)))) continue;
    signups += 1;
    if (r.checked_in) checkedIn += 1;
  }
  const linkRows = links.data ?? [];
  const views = Number(ev.data.views ?? 0);
  return {
    sponsorName: String(sponsor.data.name || "Sponsor"),
    sponsorTier: String(sponsor.data.tier || ""),
    eventTitle: String(ev.data.title || "Event"),
    eventDates: [ev.data.start_date, ev.data.end_date].filter(Boolean).join(" to "),
    venue: [ev.data.venue_name, ev.data.city].filter(Boolean).join(", "),
    signups,
    checkedIn,
    pageViews: views > 0 ? views : null,
    linkVisits: linkRows.length ? linkRows.reduce((s, l) => s + (Number(l.clicks) || 0), 0) : null,
    benefits: parseBenefits(sponsor.data.benefits),
    // Only photos still in the event gallery (a removed photo leaves old reports too).
    photos: pickReportPhotos(
      (link.photos as string[] | null) ?? [],
      (ev.data.gallery_images as string[] | null) ?? [],
    ),
  };
}
