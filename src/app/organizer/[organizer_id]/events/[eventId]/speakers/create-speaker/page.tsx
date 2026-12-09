import { SpeakerService } from "@/src/features/event_speakers/server";
import { assertEventActor } from "@/src/features/events/server";
import { CreateSpeakerForm } from "@/src/features/event_speakers/ui";
import { listAgendaItemOptions } from "@/src/features/agendas/server";
import { redirect } from "next/navigation";

export const metadata = { title: "Add speaker" };

export default async function Create_speaker({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const { organizer_id, eventId } = await params;

  const handle_speaker_submission = async (formData: FormData) => {
    "use server";
    // Public endpoint: owner/manager, or staff allowed on the Speakers tab.
    if (!(await assertEventActor(eventId, "speakers"))) throw new Error("Not allowed.");
    await SpeakerService.createNewSpeaker(formData, eventId);
    redirect(`/organizer/${organizer_id}/events/${eventId}/speakers`);
  };

  const sessions = await listAgendaItemOptions(eventId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-4xl rounded-xl shadow-lg">
        <CreateSpeakerForm
          handle_speaker_submission={handle_speaker_submission}
          sessions={sessions}
          eventId={eventId}
        />
      </div>
    </div>
  );
}
