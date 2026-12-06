import "server-only";

import { enqueueBatch } from "@/src/features/connections/server/batch.service";
import { findActiveEmailConnection } from "@/src/features/connections/server/connections.service";
import { renderEmailPreview } from "@/src/features/event_attendee/eventEmail.service";
import type { EmailIncludeBlock } from "@/src/features/event_attendee/emailTypes";
import type { EventModel } from "@/src/services/models/event.model";
import type { Registration } from "@/src/services/models/reg.type";

export type QueuedEmails = {
  batchId: string | null;
  sentNow: number;
  queued: number;
  /** Recipients beyond the plan's max-per-send (not queued; send later from Attendees → Email). */
  notQueued: number;
};

/**
 * P8: queue per-attendee ticket emails through the outbox instead of sending inline.
 * Each email is rendered for its recipient at send time (QR, team members, …), the
 * plan's daily/monthly caps apply, and anything over today's capacity is scheduled
 * for the following days. Sent only via the organizer's connected Gmail.
 *
 * `bulk` (default) uses bulk capacity so imports never eat the reserve kept for
 * live registrations; pass `bulk: false` for time-sensitive sends (approvals).
 */
export async function queueTicketEmails(opts: {
  event: EventModel;
  actorId: string;
  registrations: Registration[];
  includeBlocks?: EmailIncludeBlock[];
  bulk?: boolean;
}): Promise<QueuedEmails> {
  const recipients = opts.registrations.filter(
    (r) => (r.attendee?.email || "").trim() && r.status !== "cancelled",
  );
  if (!recipients.length) return { batchId: null, sentNow: 0, queued: 0, notQueued: 0 };

  const conn = await findActiveEmailConnection({
    ownerType: "user",
    ownerId: opts.event.organizerId,
  });
  if (!conn) throw new Error("Connect Gmail under Settings → Connections to email tickets.");

  const sample = await renderEmailPreview({
    registration: recipients[0]!,
    event: opts.event,
    kind: "registration_confirmed",
    includeBlocks: opts.includeBlocks,
  });

  const result = await enqueueBatch({
    ownerId: opts.event.organizerId,
    // Capacity lane: bulk for imports; registration_confirmed (time-sensitive) otherwise.
    kind: opts.bulk === false ? "registration_confirmed" : "import_ticket",
    subject: sample.subject,
    html: sample.html,
    text: sample.text,
    recipients: recipients.map((r) => ({
      email: String(r.attendee?.email || "").trim(),
      registrationId: r.registrationId,
      userId: r.userId || null,
      name: r.attendee?.name || null,
    })),
    mode: "send_and_schedule",
    eventId: opts.event.id,
    connectionId: conn.id,
    createdBy: opts.actorId,
    deferSendNowToOutbox: true,
    payloadExtra: {
      renderAtSend: true,
      // Rendered as the normal ticket email whatever the capacity lane.
      renderKind: "registration_confirmed",
      ...(opts.includeBlocks ? { includeBlocks: opts.includeBlocks } : {}),
    },
  });
  const handled = result.sentNow + result.queued;
  return {
    batchId: result.batchId,
    sentNow: result.sentNow,
    queued: result.queued,
    notQueued: Math.max(0, recipients.length - handled),
  };
}
