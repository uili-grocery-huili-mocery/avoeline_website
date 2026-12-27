import { notFound } from "next/navigation";
import { assertOwnedEvent, eventPassesModuleGate } from "@/src/features/events/server";
import { LockedModulePanel } from "@/src/features/permissions/ui";
import { eventIsHackathon, listTracks } from "@/src/features/hackathon/server";
import { getEventOrganizations, listPartnerTypes } from "@/src/features/organizations/server";
import { publicOrder } from "@/src/features/organizations";
import { SponsorsBoard } from "@/src/features/organizations/ui";
import { Heading } from "@/src/shared_components/ui/Text";
import { getModuleQuota } from "@/src/features/plans/server";
import { QuotaNotice } from "@/src/features/plans/ui";

export const metadata = { title: "Sponsors" };

export default async function EventSponsorsPage({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const { organizer_id, eventId } = await params;
  const event = await assertOwnedEvent(eventId);
  if (!event) notFound();
  // Phase E: Sponsors follows the plan (read-only while a lapsed module is in its window).
  if (!(await eventPassesModuleGate(event, "sponsors", "read")))
    return <LockedModulePanel moduleKey="sponsors_basic" />;

  const isHackathon = await eventIsHackathon(event);
  const tracks = isHackathon ? await listTracks(eventId) : [];
  const [orgsRaw, partnerTypes, sponsorQuota] = await Promise.all([
    getEventOrganizations(eventId),
    listPartnerTypes(event.organizerId),
    getModuleQuota({ organizerId: event.organizerId, kind: "sponsors", eventId }),
  ]);
  const orgs = publicOrder(orgsRaw, event.sponsorTiers);
  const currency = event.pricing?.currency || "PKR";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-xs font-medium text-ink-soft">Event · Sponsors</p>
        <Heading level={2} size="xl">
          Sponsors & partners
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Organizations supporting this event — tiers, benefits, and public visibility.
        </p>
      </div>
      <QuotaNotice quota={sponsorQuota} modulesHref={`/organizer/${organizer_id}/modules`} />
      <SponsorsBoard
        eventId={eventId}
        organizerId={organizer_id}
        orgs={orgs}
        sponsorTiers={event.sponsorTiers}
        tracks={tracks.map((t) => ({ id: t.id, name: t.name }))}
        isHackathon={isHackathon}
        partnerTypes={partnerTypes}
        showSponsors={!!event.showSponsors}
        showCollaborators={!!event.showCollaborators}
        showPartners={!!event.showPartners}
        currency={currency}
      />
    </div>
  );
}
