import type { BookingData } from "./types";

export type BookingParty = "organizer" | "vendor";

/** Who may accept the offer on the table, from the booking's own state (pure). */
export function acceptingParty(booking: BookingData): BookingParty | null {
  const status = String(booking.status || "");
  if (status !== "quote_sent" && status !== "quote_requested") return null;
  const price =
    Number(booking.payment?.totalAmount) || Number(booking.quote?.vendorQuote?.totalAmount) || 0;
  if (price <= 0) return null; // nothing priced yet — a request cannot be "accepted"
  const negotiation = booking.quote?.negotiation ?? [];
  const lastFrom = negotiation.length ? String(negotiation[negotiation.length - 1]?.from) : "";
  // The organizer's counter is on the table → the vendor accepts it; otherwise the
  // vendor's priced quote is on the table → the organizer accepts it.
  if (lastFrom === "organizer") return "vendor";
  return status === "quote_sent" ? "organizer" : null;
}
