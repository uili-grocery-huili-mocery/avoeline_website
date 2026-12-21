import { notFound, redirect } from "next/navigation";
import { SpeakerService } from "@/src/features/event_speakers/server";
import { speakerPhoneError } from "@/src/features/event_speakers";
import { assertEventActor } from "@/src/features/events/server";
import { CreateSpeakerForm } from "@/src/features/event_speakers/ui";
import { listAgendaItemOptions, sessionIdsForSpeaker } from "@/src/features/agendas/server";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";

export const metadata = { title: "Edit speaker" };

export default async function EditSpeakerPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string; speakerId: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const { organizer_id, eventId, speakerId } = await params;
  const { e } = await searchParams;
  if (!(await assertEventActor(eventId, "speakers"))) notFound();
  const speaker = await SpeakerService.getSpeaker(eventId, speakerId);
  if (!speaker) notFound();
  const listHref = `/organizer/${organizer_id}/events/${eventId}/speakers`;

  const save = async (formData: FormData) => {
    "use server";
    if (!(await assertEventActor(eventId, "speakers"))) throw new Error("Not allowed.");
    const phoneErr = speakerPhoneError(String(formData.get("phone") || ""));
    if (phoneErr) redirect(`${listHref}/${speakerId}/edit?e=${encodeURIComponent(phoneErr)}`);
    await SpeakerService.updateSpeaker(formData, eventId, speakerId);
    redirect(listHref);
  };

  const [sessions, selected] = await Promise.all([
    listAgendaItemOptions(eventId),
    sessionIdsForSpeaker(speakerId),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <FormFeedback error={e} />
      <CreateSpeakerForm
        handle_speaker_submission={save}
        sessions={sessions}
        eventId={eventId}
        cancelHref={listHref}
        speaker={speaker}
        selectedSessionIds={selected}
      />
    </div>
  );
}
