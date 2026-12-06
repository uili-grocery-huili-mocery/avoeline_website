"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { writeCheckIn } from "@/src/features/event_attendee/checkInWrite";
import { AuthService } from "@/src/features/auth/authService";
import { assertEventActor } from "@/src/features/events/ownership";
import { ActionResult, fail, ok } from "@/src/lib/action";

/**
 * Check an attendee in, or undo it.
 *
 * Nothing in the app set this before. `CheckInInfo` has existed on every
 * registration since they were first written — checkedIn, checkInTime,
 * checkInMethod, checkedInBy — initialized to false/null and never touched
 * again, so the check-in tile read 0% permanently, the check-in log had no rows
 * to export, and "issue certificates to everyone who checked in" had an empty
 * input set. The shape was waiting for a writer.
 *
 * Narrow on purpose. The existing attendee editor hands a whole client-supplied
 * Registration object to RegService.updateReg; this takes an id and a boolean,
 * so the only thing a caller can influence is which registration and which
 * direction — the timestamp and the operator come from the server.
 */
export async function setCheckIn(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const { withFormClientRequestId } = await import("@/src/lib/formIdempotency");
  const actor = await AuthService.getCurrentUser().catch(() => null);
  return withFormClientRequestId("checkin.set", formData, actor?.userId, () =>
    setCheckInImpl(formData),
  );
}

async function setCheckInImpl(formData: FormData): Promise<ActionResult> {
  try {
    const registrationId = String(formData.get("registrationId") ?? "").trim();
    const checkedIn = String(formData.get("checkedIn")) === "true";
    if (!registrationId) return fail("Missing registration.");

    const { data: row, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id, event_id")
      .eq("id", registrationId)
      .maybeSingle();
    if (error) throw error;
    if (!row) return fail("That registration no longer exists.");

    // The registration names its event; the event names its owner. Checking
    // someone in is an organizer action on their own event, so authorization
    // is resolved from stored data rather than anything the caller sent.
    const event = await assertEventActor(String(row.event_id ?? ""), "attendees");
    if (!event) return fail("You cannot check in attendees for that event.");

    const actor = await AuthService.getCurrentUser().catch(() => null);
    const result = await writeCheckIn({
      registrationId,
      checkedIn,
      actorId: actor?.userId || event.organizerId,
    });
    if (result.kind === "missing") return fail("That registration no longer exists.");
    if (result.kind === "cancelled") return fail("That registration was cancelled.");
    // "already": a concurrent scan won (double-tap safe) — same outcome for the user.
    if (result.kind === "already") return ok();

    const { scheduleSheetRefresh } =
      await import("@/src/features/connections/server/sheetSync.service");
    scheduleSheetRefresh(String(event.id), ["checkin", "attendees"]);

    revalidatePath(`/organizer/${event.organizerId}/events/${event.id}/attendees`);
    revalidatePath(`/organizer/${event.organizerId}/events/${event.id}`);
    return ok();
  } catch (err) {
    console.error("[setCheckIn]", err);
    return fail("Could not update check-in. Please try again.");
  }
}
