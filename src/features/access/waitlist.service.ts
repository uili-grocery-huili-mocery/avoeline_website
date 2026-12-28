import "server-only";

import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { regStatusToDb } from "@/data/statusMaps";
import { absoluteUrl } from "@/src/lib/appUrl";
import { eventPath } from "@/src/lib/readableUrls.server";
import { escapeHtml } from "@/src/lib/email";
import type { RegistrationStatus } from "@/src/services/models/reg.type";
import { sendNotification } from "@/src/lib/notifications";
import { sendViaOrganizerConnection } from "@/src/features/email/server";
import { parseHoldHours, paymentDeadlineLine, paymentDueAt } from "@/src/lib/paymentHold.logic";
import { waitlistPromotionStatus } from "./waitlistPromotion.logic";

/**
 * Promote the first waitlisted person into a freed seat. Internal (not a Server Action):
 * called by the decision/cancel actions and by the F2 payment-hold cron job.
 */
export async function promoteWaitlistTransaction(eventId: string): Promise<{
  promoted: boolean;
  registrationId?: string;
  attendeeEmail?: string;
  attendeeName?: string;
  eventTitle?: string;
  status?: RegistrationStatus;
} | null> {
  try {
    const [{ data: event }, { data: waitlisted }] = await Promise.all([
      supabaseAdmin
        .from(TABLES.EVENTS)
        .select("id, title, organizer_id, extra, requires_approval, timezone")
        .eq("id", eventId)
        .maybeSingle(),
      supabaseAdmin
        .from(TABLES.REGISTRATIONS)
        .select(
          "id, attendee_name, attendee_email, status_history, extra, final_price, payment_status, group_id, payment_proof_path",
        )
        .eq("event_id", eventId)
        .eq("status", "waitlisted")
        .order("created_at", { ascending: true })
        .limit(1),
    ]);

    if (!event) return { promoted: false };
    const row = waitlisted?.[0];
    if (!row) return { promoted: false };

    const extra = (event.extra as Record<string, unknown> | null) ?? {};
    const access = (extra.access as { requiresApproval?: boolean } | undefined) ?? {};
    const approvalRequired = Boolean(event.requires_approval ?? access.requiresApproval);
    // A paid ticket that is not paid yet goes to awaiting payment, never confirmed.
    const promotedStatus: RegistrationStatus = waitlistPromotionStatus({
      finalPrice: row.final_price,
      paymentStatus: row.payment_status,
      approvalRequired,
    });
    const now = new Date().toISOString();
    // F2: a promoted person who owes money gets the event's payment hold, like a new sign-up.
    const dueAt =
      promotedStatus === "awaiting_payment"
        ? paymentDueAt({
            holdHours: parseHoldHours(extra.paymentHoldHours),
            owesMoney: true,
            hasProof: Boolean(row.payment_proof_path),
            inGroup: Boolean(row.group_id),
          })
        : null;
    const history = Array.isArray(row.status_history) ? [...(row.status_history as unknown[])] : [];
    history.push({ status: promotedStatus, timestamp: now });

    const { error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .update({
        status: regStatusToDb(promotedStatus),
        status_history: history,
        updated_at: now,
        payment_due_at: dueAt,
        extra: { ...((row.extra as object) || {}), waitlistPosition: 0 },
      })
      .eq("id", row.id)
      .eq("status", "waitlisted");
    if (error) throw error;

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
              paymentDeadlineLine(dueAt, event.timezone as string | null),
            ]
              .filter(Boolean)
              .join(" ")
          : promotedStatus === "pending"
            ? "The organizer will review your registration."
            : "You are off the waitlist.";
        const linkLabel = owes ? "Complete your payment" : "View your ticket";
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
