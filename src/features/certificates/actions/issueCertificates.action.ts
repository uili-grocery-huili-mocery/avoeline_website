"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertOwnedEvent } from "@/src/features/events/server";
import { hasEventModuleAccess } from "@/src/features/permissions/server";
import { releaseCertificates, reserveCertificates } from "@/src/features/plans/server";
import {
  issueCertificatesForRegistrations,
  BULK_CAP,
} from "@/src/features/certificates/certificates.service";
import { rateLimit } from "@/src/lib/rateLimit";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";

const issueSchema = z.object({
  eventId: z.string().min(1),
  registrationIds: z.array(z.string().min(1)).min(1).max(BULK_CAP),
  roles: z.record(z.string(), z.string()).optional(),
  /** Default on when Drive connected. */
  archiveToDrive: z.boolean().optional(),
  clientRequestId: z.string().uuid().optional(),
});

export const issueCertificatesAction = safeAction({
  input: issueSchema,
  auth: async () => {
    return { label: "issueCertificates" };
  },
  idempotency: {
    scope: "certificate.issue",
    keyFrom: (input) => input.clientRequestId,
  },
  run: async (input) => {
    const limited = rateLimit(`cert:issue:${input.eventId}`, 10, 60);
    if (!limited.ok) {
      return safeFail("RATE_LIMIT", `Too many issue requests. Retry in ${limited.retryAfterSec}s.`);
    }

    const event = await assertOwnedEvent(input.eventId);
    if (!event) return safeFail("FORBIDDEN", "You cannot issue certificates for that event.");

    const allowed = await hasEventModuleAccess(event.organizerId, event.id, "certificates");
    if (!allowed)
      return safeFail("MODULE", "Certificates module is not enabled for this organizer.");

    // Free level: 50 per event; full level: up to the event's sign-up limit (doc 30 §2.2).
    // Atomic in enforce mode, so two runs at once cannot pass the limit.
    const { granted, check } = await reserveCertificates({
      organizerId: event.organizerId,
      eventId: input.eventId,
      amount: input.registrationIds.length,
    });
    if (granted <= 0) return safeFail("LIMIT", check.message || "Certificate limit reached.");
    const registrationIds = input.registrationIds.slice(0, granted);

    try {
      const result = await issueCertificatesForRegistrations({
        eventId: input.eventId,
        organizerId: event.organizerId,
        registrationIds,
        roles: input.roles,
        archiveToDrive: input.archiveToDrive,
      });

      await releaseCertificates(input.eventId, granted - result.issued);
      revalidatePath(`/organizer/${event.organizerId}/events/${input.eventId}/certificates`);
      const limitNote =
        granted < input.registrationIds.length
          ? ` ${input.registrationIds.length - granted} not issued: ${check.message}`
          : "";
      const archiveNote =
        result.archiveQueued > 0 ? ` Drive archive queued for ${result.archiveQueued}.` : "";
      return safeOk({
        success: true as const,
        count: result.issued,
        failedCount: result.skipped,
        message:
          result.issued > 0
            ? `Issued ${result.issued} certificate${result.issued === 1 ? "" : "s"}${result.skipped ? ` (${result.skipped} skipped)` : ""}.${archiveNote}${limitNote}`
            : result.skipped
              ? `Nothing new to issue (${result.skipped} already issued or ineligible).`
              : "Nothing to issue.",
        results: [] as const,
      });
    } catch (err) {
      await releaseCertificates(input.eventId, granted);
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: string }).code)
          : "ISSUE";
      const message = err instanceof Error ? err.message : "Could not issue certificates.";
      if (code === "NO_DRIVE" || code === "NO_GMAIL" || code === "NO_BOTH") {
        return safeFail(code, message);
      }
      return safeFail("ISSUE", message);
    }
  },
});
