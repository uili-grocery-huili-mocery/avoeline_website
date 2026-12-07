import { HackathonTabGate } from "@/src/features/hackathon/server";
import { HackathonTrackManagePage } from "@/src/features/hackathon/server";

export const metadata = { title: "Competition" };

export default async function EventTrackManagePage(props: {
  params: Promise<{ organizer_id: string; eventId: string; trackId: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const { organizer_id, eventId } = await props.params;
  return (
    <HackathonTabGate organizerId={organizer_id} eventId={eventId}>
      <HackathonTrackManagePage {...props} />
    </HackathonTabGate>
  );
}
