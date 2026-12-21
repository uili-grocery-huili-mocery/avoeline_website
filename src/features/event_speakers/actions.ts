"use server";

import { revalidatePath } from "next/cache";
import { assertEventActor } from "@/src/features/events/server";
import { SpeakerService } from "./types/speakers.service";

/** Remove a speaker and unlink them from agenda sessions (C-20). */
export async function deleteSpeakerAction(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const speakerId = String(formData.get("speakerId") ?? "");
  const actor = await assertEventActor(eventId, "speakers");
  if (!actor || !speakerId) return;
  await SpeakerService.deleteSpeaker(eventId, speakerId);
  revalidatePath(`/organizer/${actor.organizerId}/events/${eventId}/speakers`);
  revalidatePath(`/organizer/${actor.organizerId}/events/${eventId}/agenda`);
  revalidatePath(`/events/${eventId}`);
}
