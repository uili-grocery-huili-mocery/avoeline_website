import { BookingServices } from "@/src/features/bookings/bookings.service";
import { NotificationServices } from "@/src/services/notification.services";
import { BookingData } from "@/src/features/bookings/types";
import { NegotiationMessage } from "@/src/features/bookings/types";
import { notFound } from "next/navigation";
import { StatusHistoryEntry } from "@/src/features/bookings/types";
import VendorCounterOfferForm from "./VendorCounterOffer";
import Link from "next/link";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { buttonClass } from "@/src/lib/ui";
import { AuthService } from "@/src/features/auth/authService";
import { PageShell } from "@/src/shared_components/ui/PageShell";

export const metadata = { title: "Counter offer" };

export default async function CounterOfferFormOrganizer({
  params,
}: {
  params: Promise<{ vendor_id: string; booking_id: string }>;
}) {
  const { vendor_id, booking_id } = await params;
  const booking: BookingData | null = await BookingServices.getBookingById(booking_id);

  if (!booking) {
    notFound();
  }

  async function onSubmitCounter(targetBudget: number, message: string) {
    "use server";
    // "from vendor": this is the vendor's own counter-offer. The organizer twin
    // of this page says "from organizer"; this side was a copy-paste that left
    // the wrong role in the text the other party reads.
    const message_String = `This is target Budget from vendor ${targetBudget}. ${message}`;

    const new_neg_message: NegotiationMessage = {
      from: "vendor",
      message: message_String,
      timestamp: new Date(),
    };

    const new_status_history: StatusHistoryEntry = {
      status: "quote_sent",
      timestamp: new Date(),
    };

    // Read the booking fresh (never mutate the page's copy) and only let this
    // booking's own vendor counter it.
    const [fresh, me] = await Promise.all([
      BookingServices.getBookingById(booking_id),
      AuthService.getCurrentUser(),
    ]);
    if (!fresh || !me || fresh.vendorId !== me.userId) return;

    fresh.statusHistory.push(new_status_history);
    fresh.quote.negotiation.push(new_neg_message);
    if (fresh.quote.vendorQuote) {
      fresh.quote.vendorQuote.totalAmount = targetBudget;
    }
    if (fresh.payment?.totalAmount) {
      fresh.payment.totalAmount = targetBudget;
    }
    await BookingServices.update_booking(fresh);

    // `fresh` was read server-side, so its organizerId is trustworthy.
    await NotificationServices.createNotification({
      userId: fresh.organizerId,
      type: "vendor_quote",
      title: "Counter-offer received",
      message: `A vendor countered with Rs ${targetBudget.toLocaleString()}.`,
      deepLink: `/organizer/${fresh.organizerId}/quotes?quote=${fresh.bookingId}`,
    });
  }

  return (
    <PageShell>
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Counter offer"
          description="Propose a revised total, and say what changes to make it work."
          actions={
            <Link
              href={`/vendor/${vendor_id}/quotes?tab=active&quote=${booking.bookingId}`}
              className={buttonClass("secondary", "md")}
            >
              Back to quote
            </Link>
          }
        />
        <VendorCounterOfferForm bookingData={booking} onSubmitCounter={onSubmitCounter} />
      </div>
    </PageShell>
  );
}
