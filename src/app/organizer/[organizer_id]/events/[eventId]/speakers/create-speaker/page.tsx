import { redirect } from "next/navigation";
import { SpeakerService } from "@/src/features/event_speakers/server";
import { speakerPhoneError } from "@/src/features/event_speakers";
import { assertEventActor } from "@/src/features/events/server";
import { CreateSpeakerForm } from "@/src/features/event_speakers/ui";
import { listAgendaItemOptions } from "@/src/features/agendas/server";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";

export const metadata = { title: "Add speaker" };

export default async function Create_speaker({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const { organizer_id, eventId } = await params;
  const { e } = await searchParams;
  const listHref = `/organizer/${organizer_id}/events/${eventId}/speakers`;

  const handle_speaker_submission = async (formData: FormData) => {
    "use server";
    // Public endpoint: owner/manager, or staff allowed on the Speakers tab.
    if (!(await assertEventActor(eventId, "speakers"))) throw new Error("Not allowed.");
    const phoneErr = speakerPhoneError(String(formData.get("phone") || ""));
    if (phoneErr) redirect(`${listHref}/create-speaker?e=${encodeURIComponent(phoneErr)}`);
    await SpeakerService.createNewSpeaker(formData, eventId);
    redirect(listHref);
  };

  const sessions = await listAgendaItemOptions(eventId);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <FormFeedback error={e} />
      <CreateSpeakerForm
        handle_speaker_submission={handle_speaker_submission}
        sessions={sessions}
        eventId={eventId}
        cancelHref={listHref}
      />
    </div>
  );
}
