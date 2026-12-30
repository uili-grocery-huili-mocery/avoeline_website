"use server";

import { revalidatePath } from "next/cache";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { AuthService } from "@/src/features/auth/server";
import { assertEventActor } from "@/src/features/events/server";
import { hasEventModuleAccess } from "@/src/features/permissions/server";
import { pickReportPhotos } from "@/src/lib/sponsorReport.logic";
import { createSponsorReportLink, setSponsorReportLinkEnabled } from "../sponsorReport.service";

export type SponsorLinkResult = { ok: true; url: string } | { ok: false; error: string };

/** F5: a private 90-day report link for one sponsor (Sponsors full level). */
export async function createSponsorReportLinkAction(
  _prev: unknown,
  formData: FormData,
): Promise<SponsorLinkResult> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  const sponsorId = String(formData.get("sponsorId") ?? "").trim();
  const event = await assertEventActor(eventId, "sponsors");
  if (!event) return { ok: false, error: "You cannot manage sponsors for that event." };
  if (!(await hasEventModuleAccess(event.organizerId, eventId, "sponsors_full"))) {
    return { ok: false, error: "Sponsor reports come with the full Sponsors module." };
  }
  const { data: sponsor } = await supabaseAdmin
    .from(TABLES.EVENT_SPONSORS_PARTNERS)
    .select("id")
    .eq("id", sponsorId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!sponsor) return { ok: false, error: "Sponsor not found." };
  const photos = pickReportPhotos(formData.getAll("photos").map(String), event.galleryImages ?? []);
  const user = await AuthService.getCurrentUser();
  const token = await createSponsorReportLink({
    eventId,
    sponsorId,
    photos,
    createdBy: user?.userId ?? null,
  });
  revalidatePath(`/organizer/${event.organizerId}/events/${eventId}/sponsors`);
  return { ok: true, url: `/sponsor-report/${token}` };
}

export async function toggleSponsorReportLink(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  const linkId = String(formData.get("linkId") ?? "").trim();
  const event = await assertEventActor(eventId, "sponsors");
  if (!event || !linkId) return;
  await setSponsorReportLinkEnabled(eventId, linkId, formData.get("enabled") === "1");
  revalidatePath(`/organizer/${event.organizerId}/events/${eventId}/sponsors`);
}
