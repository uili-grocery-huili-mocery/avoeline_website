import "server-only";

import { AuthService } from "@/src/features/auth/server";
import { isSupportViewer } from "@/src/features/admin/server";
import { BookingServices } from "./bookings.service";
import type { BookingData } from "./types";

import type { BookingParty } from "./bookingTurn.logic";

export type { BookingParty };

/**
 * A booking, only for one of its two parties (2026-12-09 QA).
 *
 * Booking pages and actions used to load a booking by the id in the URL or in the
 * request and never check who was asking: any organizer could open or counter any
 * booking, any vendor could price any booking. This is the one rule they share: the
 * signed-in user must be this booking's organizer (or vendor). Platform support staff
 * may read (`allowSupport`) but never act.
 */
export async function getBookingForParty(
  bookingId: string,
  party: BookingParty,
  opts: { allowSupport?: boolean } = {},
): Promise<{ booking: BookingData; userId: string; asSupport: boolean } | null> {
  if (!bookingId) return null;
  const [booking, me] = await Promise.all([
    BookingServices.getBookingById(bookingId),
    AuthService.getCurrentUser().catch(() => null),
  ]);
  if (!booking || !me?.userId) return null;
  const owner = party === "organizer" ? booking.organizerId : booking.vendorId;
  if (owner && String(owner) === me.userId) {
    return { booking, userId: me.userId, asSupport: false };
  }
  if (opts.allowSupport && isSupportViewer(me)) {
    return { booking, userId: me.userId, asSupport: true };
  }
  return null;
}

export { acceptingParty } from "./bookingTurn.logic";
