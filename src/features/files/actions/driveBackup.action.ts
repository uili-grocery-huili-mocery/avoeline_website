"use server";

import { revalidatePath } from "next/cache";
import { AuthService } from "@/src/features/auth/authService";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { fail, ok } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { rateLimit } from "@/src/lib/rateLimit";
import { startDriveBackup } from "@/src/features/files/driveBackup.service";

/** "Back up to my Drive" / "Continue backup" on the event Files tab (owner only). */
export async function startDriveBackupAction(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  const event = await assertOwnedEvent(eventId);
  const user = await AuthService.getCurrentUser();
  if (!event || !user?.userId) finishForm(formData, "/", fail("You cannot back up this event."));
  const back = `/organizer/${event!.organizerId}/events/${eventId}/files`;

  const limited = rateLimit(`drive-backup:${user!.userId}`, 12, 600);
  if (!limited.ok) finishForm(formData, back, fail("Too many backup requests. Try again shortly."));

  const r = await startDriveBackup({
    organizerId: event!.organizerId,
    eventId,
    actorId: user!.userId,
  });
  revalidatePath(back);
  finishForm(formData, back, r.ok ? ok() : fail(r.error), r.ok ? r.message : undefined);
}
