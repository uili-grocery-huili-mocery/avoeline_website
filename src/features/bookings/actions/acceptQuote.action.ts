"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/src/lib/action";
import { NotificationServices } from "@/src/services/notification.services";
import { patchBookingFields } from "../bookings.service";
import { acceptingParty, getBookingForParty, type BookingParty } from "../bookingAccess";

/**
 * Accept the offer on the table (2026-12-09 QA, replaces the inline page actions).
 *
 * The old actions had no auth at all and saved the whole booking object the browser
 * sent — price, parties and status included — for any booking id. Now: only the id
 * comes from the client; the booking is re-read; the caller must be the party whose
 * turn it is (organizer accepts the vendor's priced quote, vendor accepts the
 * organizer's counter); and only status, history and confirmation time change.
 */
export async function acceptQuoteAction(
  bookingId: string,
  as: BookingParty,
): Promise<ActionResult> {
  try {
    if (as !== "organizer" && as !== "vendor") return fail("Not allowed.");
    const access = await getBookingForParty(String(bookingId || ""), as);
    if (!access) return fail("That booking is not yours.");
    const { booking } = access;
    const turn = acceptingParty(booking);
    if (turn !== as) {
      return fail(
        turn === null
          ? "There is no priced offer to accept yet."
          : "The other party has to respond to this offer.",
      );
    }
    const now = new Date().toISOString();
    await patchBookingFields(booking.bookingId, {
      status: "quote_accepted",
      // History entries may carry Date objects from the mapper; store them as JSON.
      status_history: JSON.parse(
        JSON.stringify([
          ...(booking.statusHistory ?? []),
          { status: "quote_accepted", timestamp: now, by: as },
        ]),
      ),
      confirmed_at: now,
    });
    const otherParty = as === "organizer" ? booking.vendorId : booking.organizerId;
    if (otherParty) {
      await NotificationServices.createNotification({
        userId: String(otherParty),
        type: "booking_confirmation",
        title: "Quote accepted",
        message:
          as === "organizer"
            ? "The organizer accepted your quote."
            : "The vendor accepted your counter-offer.",
        deepLink:
          as === "organizer"
            ? `/vendor/${booking.vendorId}/bookings/${booking.bookingId}`
            : `/organizer/${booking.organizerId}/booking-details/${booking.bookingId}`,
      });
    }
    revalidatePath(`/vendor/${booking.vendorId}`, "layout");
    revalidatePath(`/organizer/${booking.organizerId}`, "layout");
    return ok();
  } catch (err) {
    console.error("[acceptQuoteAction]", err);
    return fail("Could not accept the quote. Please try again.");
  }
}
