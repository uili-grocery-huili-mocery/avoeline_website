import { notFound } from "next/navigation";
import { assertOwnedEvent } from "@/src/features/events/server";
import { getPlatformBillingSettings } from "@/src/features/billing/server";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { getEventPassState, listTopupProducts } from "@/src/features/plans/server";
import { EventPassPanel } from "@/src/features/plans/ui";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Event Pass" };

/** Event Pass and top-ups for one event (doc 30 §5). Owner only. */
export default async function EventPassPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const { organizer_id, eventId } = await params;
  const { e, ok } = await searchParams;
  const event = await assertOwnedEvent(eventId);
  if (!event) notFound();
  const [state, topups, billing, hasFullPlan] = await Promise.all([
    getEventPassState(eventId),
    listTopupProducts(),
    getPlatformBillingSettings(),
    hasModuleAccess(event.organizerId, "certificates_full"),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="mb-1 text-xs font-medium text-ink-soft">Event · Event Pass</p>
        <Heading level={2} size="xl">
          Event Pass and top-ups
        </Heading>
      </div>
      <FormFeedback error={e} success={ok} />
      <EventPassPanel
        eventId={eventId}
        returnTo={`/organizer/${organizer_id}/events/${eventId}/pass`}
        state={state}
        topups={topups}
        billing={billing}
        hasFullPlan={hasFullPlan}
      />
    </div>
  );
}
