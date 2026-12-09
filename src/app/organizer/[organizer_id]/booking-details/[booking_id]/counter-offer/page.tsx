import { BookingServices, getBookingForParty } from "@/src/features/bookings/server";
import { NotificationServices } from "@/src/services/notification.services";
import type { BookingData } from "@/src/features/bookings";
import type { NegotiationMessage } from "@/src/features/bookings";
import { notFound } from "next/navigation";
import type { StatusHistoryEntry } from "@/src/features/bookings";
import OrganizerCounterOfferForm from "./ClientCounterOffer";
import { Breadcrumbs } from "@/src/shared_components/ui/Breadcrumbs";
import { PageShell } from "@/src/shared_components/ui/PageShell";

export const metadata = { title: "Counter offer" };

export default async function CounterOfferFormOrganizer({
  params,
}: {
  params: Promise<{ organizer_id: string; booking_id: string }>;
}) {
  const { organizer_id, booking_id } = await params;
  const access = await getBookingForParty(booking_id, "organizer");
  if (!access || access.booking.organizerId !== organizer_id) {
    notFound();
  }
  const booking: BookingData = access.booking;

  async function onSubmitCounter(targetBudget: number, message: string) {
    "use server";

    // A Server Action is a public endpoint, so the amount is validated here and
    // not only in the form. Sending a negative or zero target is exactly how the
    // booking this page was opened on ended up quoted at PKR -20.
    if (!Number.isFinite(targetBudget) || targetBudget <= 0) {
      throw new Error("A counter-offer must be a positive amount.");
    }

    // Re-read rather than mutating the `booking` captured when this page
    // rendered. update_booking rewrites the whole document, so writing back a
    // copy from render time silently discards anything changed since — and the
    // vendor's quote screen writes to the same document. prep-quote already
    // re-fetches for this reason; this action did not.
    // Re-checked on every call: a Server Action is a public endpoint.
    const freshAccess = await getBookingForParty(booking_id, "organizer");
    if (!freshAccess) throw new Error("That booking is not yours.");
    const fresh: BookingData = freshAccess.booking;

    const negotiation: NegotiationMessage = {
      from: "organizer",
      message: `Target budget: Rs ${targetBudget.toLocaleString()}. ${message}`.trim(),
      timestamp: new Date(),
    };

    const statusEntry: StatusHistoryEntry = {
      status: "quote_requested",
      timestamp: new Date(),
    };

    const updated: BookingData = {
      ...fresh,
      statusHistory: [...(fresh.statusHistory ?? []), statusEntry],
      quote: {
        ...fresh.quote,
        negotiation: [...(fresh.quote?.negotiation ?? []), negotiation],
        vendorQuote: fresh.quote?.vendorQuote
          ? { ...fresh.quote.vendorQuote, totalAmount: targetBudget }
          : fresh.quote?.vendorQuote,
      },
      payment: { ...fresh.payment, totalAmount: targetBudget },
    };

    await BookingServices.update_booking(updated);

    await NotificationServices.createNotification({
      userId: fresh.vendorId,
      type: "vendor_quote",
      title: "Counter-offer received",
      message: `The organizer countered with a target budget of Rs ${targetBudget.toLocaleString()}.`,
      deepLink: `/vendor/${fresh.vendorId}/quotes/${fresh.bookingId}`,
    });
  }

  // The form was rendered bare into the layout's <main>, so it sat flush against
  // the top of the viewport with no breathing room on any side.
  return (
    <PageShell>
      <Breadcrumbs
        items={[
          { label: "Vendor bookings", href: `/organizer/${organizer_id}/all-vendors` },
          { label: "Booking", href: `/organizer/${organizer_id}/booking-details/${booking_id}` },
          { label: "Counter offer" },
        ]}
      />
      <OrganizerCounterOfferForm bookingData={booking} onSubmitCounter={onSubmitCounter} />
    </PageShell>
  );
}
