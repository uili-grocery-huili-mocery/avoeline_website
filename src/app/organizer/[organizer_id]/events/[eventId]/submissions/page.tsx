import HackathonWorkspace from "@/src/features/hackathon/components/HackathonWorkspace";
import { HackathonTabGate } from "@/src/features/hackathon/components/HackathonTabGate";
import { StorageUsageBanner } from "@/src/features/files/components/StorageUsageBanner";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Submissions" };

export default async function EventSubmissionsPage(props: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams: Promise<{ edit?: string; e?: string; ok?: string; tab?: string; track?: string }>;
}) {
  const { organizer_id, eventId } = await props.params;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-2xs font-medium uppercase tracking-wider text-ink-soft">
          Event · Submissions
        </p>
        <Heading level={2} size="xl">
          Submissions
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Review task and final project submissions from competing teams.
        </p>
      </div>
      <HackathonTabGate organizerId={organizer_id} eventId={eventId}>
        <StorageUsageBanner organizerId={organizer_id} />
        <HackathonWorkspace {...props} view="submissions" />
      </HackathonTabGate>
    </div>
  );
}
