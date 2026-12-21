import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { EventService } from "@/src/services/event.service";
import { assertOwnedEvent } from "@/src/features/events/server";
import { EditBasicsForm } from "@/src/features/events/ui";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { buttonClass } from "@/src/lib/ui";
import { Heading } from "@/src/shared_components/ui/Text";
import { registrationBoundInstant } from "@/src/lib/registrationState";
import { toEventLocalInput } from "@/src/lib/datetime";

export const metadata = { title: "Edit" };

export const dynamic = "force-dynamic";

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const { organizer_id, eventId } = await params;
  const sp = await searchParams;
  const owned = await assertOwnedEvent(eventId);
  if (!owned) {
    const event = await EventService.getEventByID(eventId);
    if (!event) notFound();
    redirect(`/organizer/${organizer_id}/events/${eventId}`);
  }

  // Base (General) fee — not the first tier, which may be a cheaper Early Bird.
  const tiers = owned.pricing?.tiers ?? [];
  const generalTier =
    tiers.find((t) => /^\s*general\s*$/i.test(t.name || "")) ??
    (tiers.length === 1 && !tiers[0]!.availableUntil ? tiers[0] : undefined);
  const ticketPrice =
    Number(owned.PriceOfTicket) ||
    Number(generalTier?.price) ||
    Math.max(0, ...tiers.map((t) => Number(t.price) || 0));
  const isFree = owned.pricing?.isFree !== false && ticketPrice <= 0;
  const tz = owned.schedule?.timezone;
  const localBound = (raw: string | undefined, edge: "start" | "end") => {
    const instant = registrationBoundInstant(raw, edge, tz);
    return instant ? toEventLocalInput(instant, tz || "UTC") : "";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading level={2} size="xl">
            Edit event
          </Heading>
          <p className="mt-1 text-sm text-ink-soft">
            Update title, schedule, location, registration window, media, capacity and the regular
            ticket price.
          </p>
        </div>
        <Link
          href={`/organizer/${organizer_id}/events/${eventId}`}
          className={buttonClass("ghost", "sm")}
        >
          Back to overview
        </Link>
      </div>
      <FormFeedback error={sp.e} success={sp.ok} />
      <EditBasicsForm
        initial={{
          eventId,
          organizerId: organizer_id,
          title: owned.title || "",
          description: owned.description || "",
          shortDescription: owned.shortDescription || "",
          startDate: String(owned.schedule?.startDate || ""),
          endDate: String(owned.schedule?.endDate || ""),
          startTime: String(owned.schedule?.startTime || ""),
          endTime: String(owned.schedule?.endTime || ""),
          bannerImage: typeof owned.bannerImage === "string" ? owned.bannerImage : "",
          galleryImages: (owned.galleryImages ?? []).filter(
            (u): u is string => typeof u === "string",
          ),
          totalSeats: Number(owned.capacity?.totalSeats) || 0,
          ticketType: isFree ? "free" : "paid",
          ticketPrice,
          paymentInstructions: owned.paymentInstructions || "",
          venueName: owned.location?.venueName || "",
          address: owned.location?.address || "",
          city: owned.location?.city || "",
          mapsUrl: owned.mapsUrl || owned.mapUrl || "",
          registrationOpens: localBound(owned.registration?.registrationOpenDate, "start"),
          registrationCloses: localBound(owned.registration?.registrationCloseDate, "end"),
          takesRegistrations: owned.requiresRegistration !== false,
        }}
      />
    </div>
  );
}
