import "server-only";

import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { absoluteUrl } from "@/src/lib/appUrl";
import { eventPath } from "@/src/lib/readableUrls.server";
import { escapeHtml } from "@/src/lib/email";
import type { RegistrationStatus } from "@/src/services/models/reg.type";
import { sendNotification } from "@/src/lib/notifications";
import { sendViaOrganizerConnection } from "@/src/features/email/server";
import { paymentDeadlineLine } from "@/src/lib/paymentHold.logic";
import { claimDeadlineLine, parseClaimHours } from "@/src/lib/waitlistClaim.logic";

/**
 * Promote the first waitlisted person into a freed seat. Internal (not a Server Action):
 * called by the decision/cancel actions, the hold/claim cron job and seat filling.
 */
type PromotedRow = {
  id: string;
  attendee_name: string | null;
  attendee_email: string | null;
  owes: boolean;
  approval: boolean;
  payment_due_at: string | null;
  claim_due_at: string | null;
};

export async function promoteWaitlistTransaction(eventId: string): Promise<{
  promoted: boolean;
  registrationId?: string;
  attendeeEmail?: string;
  attendeeName?: string;
  eventTitle?: string;
  status?: RegistrationStatus;
} | null> {
  try {
    const { data: event } = await supabaseAdmin
      .from(TABLES.EVENTS)
      .select("id, title, organizer_id, extra, timezone")
      .eq("id", eventId)
      .maybeSingle();
    if (!event) return { promoted: false };
    const extra = (event.extra as Record<string, unknown> | null) ?? {};

    // F9: one atomic, locked promotion in the database (FOR UPDATE SKIP LOCKED), so a
    // freed seat is never given to two people. It also sets the claim deadline.
    const { data: rows, error } = await supabaseAdmin.rpc("promote_next_waitlisted", {
      p_event_id: eventId,
      p_claim_hours: parseClaimHours(extra.waitlistClaimHours),
    });
    if (error) throw error;
    const row = (rows as PromotedRow[] | null)?.[0];
    if (!row) return { promoted: false };
    // Same rule as waitlistPromotion.logic.ts: owing money never means confirmed.
    const promotedStatus: RegistrationStatus = row.owes
      ? "awaiting_payment"
      : row.approval
        ? "pending"
        : "confirmed";

    const result = {
      promoted: true,
      registrationId: row.id,
      attendeeEmail: row.attendee_email || undefined,
      attendeeName: row.attendee_name || undefined,
      eventTitle: String(event.title || "Event"),
      status: promotedStatus,
    };

    // The seat is already given; a mail failure must not report the promotion as failed.
    if (result.attendeeEmail && result.registrationId && event.organizer_id) {
      try {
        const ticketUrl = await absoluteUrl(
          await eventPath(eventId, `/ticket/${result.registrationId}`),
        );
        const subject = `A place has opened up at ${result.eventTitle}`;
        const owes = promotedStatus === "awaiting_payment";
        const next = owes
          ? [
              "To keep it, complete your payment and upload the proof from your ticket page.",
              paymentDeadlineLine(row.payment_due_at, event.timezone as string | null),
            ]
              .filter(Boolean)
              .join(" ")
          : promotedStatus === "pending"
            ? "The organizer will review your registration."
            : claimDeadlineLine(row.claim_due_at, event.timezone as string | null) ||
              "You are off the waitlist.";
        const linkLabel = owes
          ? "Complete your payment"
          : row.claim_due_at
            ? "Keep my seat"
            : "View your ticket";
        const html = `<p>Good news — a place at <strong>${escapeHtml(result.eventTitle || "the event")}</strong> has opened up. ${escapeHtml(next)}</p>
<p><a href="${escapeHtml(ticketUrl)}">${linkLabel}</a></p>`;
        const text = `Good news — a place at ${result.eventTitle || "the event"} has opened up. ${next} ${linkLabel}: ${ticketUrl}`;
        await sendViaOrganizerConnection({
          organizerId: String(event.organizer_id),
          to: result.attendeeEmail,
          subject,
          html,
          text,
          kind: "waitlist_promoted",
          eventId,
        });

        await sendNotification(result.registrationId || result.attendeeEmail, "waitlist_promoted", {
          attendeeName: result.attendeeName || "Attendee",
          eventTitle: result.eventTitle || "Event",
          eventId,
        }).catch((err) =>
          console.error("[promoteWaitlistTransaction] sendNotification error:", err),
        );
      } catch (err) {
        console.error("[promoteWaitlistTransaction] notify failed", { eventId, err });
      }
    }

    return result;
  } catch (err) {
    console.error("[promoteWaitlistTransaction] failed", { eventId, err });
    return null;
  }
}
