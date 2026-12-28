"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { assertOwnedEvent } from "@/src/features/events/server";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";
import { rateLimit } from "@/src/lib/rateLimit";

/**
 * S9 · Revoke one issued certificate. The certificate stops downloading and
 * emailing, and its sealed verification record flips to "revoked" so /verify
 * says so (the record itself is never deleted). The person shows up again under
 * "not issued" and can be re-issued with a new code.
 */
export const revokeCertificateAction = safeAction({
  input: z.object({
    eventId: z.string().uuid(),
    certificateId: z.string().uuid(),
  }),
  run: async ({ eventId, certificateId }) => {
    const event = await assertOwnedEvent(eventId);
    if (!event) return safeFail("FORBIDDEN", "You cannot revoke certificates for that event.");
    const { hasEventModuleAccess } = await import("@/src/features/permissions/server");
    if (!(await hasEventModuleAccess(event.organizerId, event.id, "certificates"))) {
      return safeFail("MODULE", "Renew the Certificates module to revoke certificates.");
    }
    const limited = rateLimit(`cert:revoke:${eventId}`, 30, 60);
    if (!limited.ok) return safeFail("RATE_LIMIT", "Too many changes. Try again shortly.");

    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from(TABLES.CERTIFICATES)
      .update({ status: "revoked", updated_at: now })
      .eq("id", certificateId)
      .eq("event_id", eventId)
      .neq("status", "revoked")
      .select("id");
    if (error) return safeFail("WRITE", "Could not revoke that certificate.");
    if (!data?.length) return safeFail("NOT_FOUND", "That certificate is already revoked or gone.");

    // Only status + revoked_at may change on the sealed record (DB trigger).
    await supabaseAdmin
      .from(TABLES.CERTIFICATE_VERIFICATIONS)
      .update({ status: "revoked", revoked_at: now })
      .eq("certificate_id", certificateId);

    revalidatePath(`/organizer/${event.organizerId}/events/${eventId}/certificates`);
    return safeOk({ revoked: true });
  },
});
