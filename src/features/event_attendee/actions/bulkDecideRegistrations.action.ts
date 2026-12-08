"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusToDb } from "@/data/statusMaps";
import { assertEventActor } from "@/src/features/events/server";
import { approveDisabledReason } from "@/src/features/event_attendee/approveDisabledReason";
import { maybeAutoEventEmail } from "@/src/features/event_attendee/eventEmail.service";
import { queueTicketEmails } from "@/src/features/event_attendee/queueEmails.service";
import { AuthService } from "@/src/features/auth/server";
import { maybeRevealHackathonAccessCodes } from "@/src/features/hackathon/server";
import { isPaidEvent } from "@/src/features/registration/server";
import { EventService } from "@/src/services/event.service";
import { RegService } from "@/src/services/registeration.service";
import { sendViaOrganizerConnection } from "@/src/features/email/server";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";
import { mapWithConcurrency } from "@/src/lib/concurrency";

const schema = z.object({
  eventId: z.string().uuid(),
  registrationIds: z.array(z.string().uuid()).min(1).max(200),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().max(2000).optional().default(""),
  clientRequestId: z.string().uuid().optional(),
});

export const bulkDecideRegistrationsAction = safeAction({
  input: schema,
  auth: async () => ({ label: "bulkDecideRegistrations" }),
  idempotency: {
    scope: "registration.decide.bulk",
    keyFrom: (input) => input.clientRequestId,
  },
  run: async (input) => {
    const event = await assertEventActor(input.eventId, "attendees");
    if (!event) return safeFail("FORBIDDEN", "Not allowed.");
    const fullEvent = await EventService.getEventByID(input.eventId);
    if (!fullEvent) return safeFail("NOT_FOUND", "Event not found.");
    const paid = isPaidEvent(fullEvent);
    const regs = await RegService.getRegsOfEvent(input.eventId);
    const byId = new Map(regs.map((r) => [r.registrationId, r]));

    // Independent per registration → bounded parallel (4: rejections send through the
    // organizer's Gmail). Order of results = order of input.
    const outcomes = await mapWithConcurrency(
      input.registrationIds,
      4,
      async (id): Promise<"approved" | "rejected" | "skipped"> => {
        const reg = byId.get(id);
        if (!reg) {
          return "skipped" as const;
        }
        if (reg.status !== "pending" && reg.status !== "awaiting_payment") {
          return "skipped" as const;
        }

        if (input.decision === "approve") {
          const block = approveDisabledReason({
            isPaid: paid,
            status: reg.status,
            proofPath: reg.payment?.proofPath,
            paymentStatus: reg.payment?.paymentStatus,
          });
          if (block) {
            return "skipped" as const;
          }
          const now = new Date().toISOString();
          const history = [
            ...(reg.statusHistory || []),
            { status: "confirmed" as const, timestamp: now },
          ];
          const { error } = await supabaseAdmin
            .from(TABLES.REGISTRATIONS)
            .update({
              status: regStatusToDb("confirmed"),
              status_history: history,
              updated_at: now,
            })
            .eq("id", id);
          if (error) throw error;
          await maybeRevealHackathonAccessCodes(id);
          // P8: confirmation emails are queued once after the loop (no per-row re-read/send).
          await maybeAutoEventEmail(id).catch(() => null);
          return "approved" as const;
        } else {
          const now = new Date().toISOString();
          const history = [
            ...(reg.statusHistory || []),
            { status: "rejected" as const, timestamp: now },
          ];
          const reason = String(input.reason || "").trim();
          const { error } = await supabaseAdmin
            .from(TABLES.REGISTRATIONS)
            .update({
              status: regStatusToDb("rejected"),
              status_history: history,
              updated_at: now,
            })
            .eq("id", id);
          if (error) throw error;
          const email = reg.attendee?.email;
          if (email) {
            const { renderRegistrationKindEmail } = await import("@/src/features/email/server");
            const subject = `About your registration for ${fullEvent.title}`;
            const rendered = await renderRegistrationKindEmail({
              kind: "registration_rejected",
              registration: reg,
              event: fullEvent,
              subject,
              bodyPlain: reason
                ? `Your registration was not approved. Reason: ${reason}`
                : "Your registration was not approved by the organizer.",
              includeBlocks: [],
              rejectReason: reason || null,
            });
            await sendViaOrganizerConnection({
              organizerId: fullEvent.organizerId,
              to: email,
              subject: rendered.subject,
              html: rendered.html,
              text: rendered.text,
              kind: "registration_rejected",
              eventId: input.eventId,
            }).catch(() => null);
          }
          return "rejected" as const;
        }
      },
    );
    const approvedIds = input.registrationIds.filter((_, i) => outcomes[i] === "approved");
    const approved = approvedIds.length;
    const rejected = outcomes.filter((o) => o === "rejected").length;
    const skipped = outcomes.filter((o) => o === "skipped").length;

    // P8: approvals are time-sensitive (reserve lane), rendered per attendee at send time.
    if (approvedIds.length) {
      const actor = await AuthService.getCurrentUser();
      const approvedSet = new Set(approvedIds);
      const fresh = (await RegService.getRegsOfEvent(input.eventId)).filter((r) =>
        approvedSet.has(r.registrationId),
      );
      await queueTicketEmails({
        event: fullEvent,
        actorId: actor?.userId || fullEvent.organizerId,
        registrations: fresh,
        bulk: false,
      }).catch((err) => {
        console.warn(
          "[bulkDecide] confirmation emails not queued",
          err instanceof Error ? err.message : err,
        );
      });
    }

    revalidatePath(`/organizer/${event.organizerId}/events/${input.eventId}/attendees`);
    revalidatePath(`/organizer/${event.organizerId}/events/${input.eventId}`);
    return safeOk({ approved, rejected, skipped });
  },
});
