import { notFound, redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/authService";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { EntityFilesPanel } from "@/src/features/connections/components/EntityFilesPanel";
import { StorageUsageBanner } from "@/src/features/files/components/StorageUsageBanner";
import { DriveBackupPanel } from "@/src/features/files/components/DriveBackupPanel";
import { EventDriveFoldersPanel } from "@/src/features/files/components/EventDriveFoldersPanel";
import { staffMayOpenTab } from "@/src/features/hackathon/staffEventAccess";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Files" };

export default async function EventFilesPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const [{ organizer_id, eventId }, { e, ok }] = await Promise.all([params, searchParams]);
  const user = await AuthService.getCurrentUser();
  if (!user) redirect(`/auth/signin?next=/organizer/${organizer_id}/events/${eventId}/files`);

  const owned = await assertOwnedEvent(eventId);
  const mayStaff = await staffMayOpenTab(eventId, "files");
  if (!owned && !mayStaff) notFound();

  const connectionsHref = `/organizer/${organizer_id}/connections`;
  const selfHref = `/organizer/${organizer_id}/events/${eventId}/files`;
  const storageOwnerId = owned?.organizerId || organizer_id;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-2xs font-medium uppercase tracking-wider text-ink-soft">
          Event · Files
        </p>
        <Heading level={2} size="xl">
          Files & Drive
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Payment proofs, submissions, certificates and exports are stored in your Avoeline storage.
          Back them up to Google Drive whenever you like, and link Docs, Sheets and Slides from
          Drive.
        </p>
      </div>
      <FormFeedback error={e} success={ok} />
      <StorageUsageBanner organizerId={storageOwnerId} full />
      {owned ? (
        <DriveBackupPanel eventId={eventId} connectionsHref={connectionsHref} returnTo={selfHref} />
      ) : null}
      <EventDriveFoldersPanel eventId={eventId} connectionsHref={connectionsHref} />
      <EntityFilesPanel
        ownerType="user"
        ownerId={organizer_id}
        entityType="event"
        entityId={eventId}
        connectionsHrefOwnerId={organizer_id}
      />
    </div>
  );
}
