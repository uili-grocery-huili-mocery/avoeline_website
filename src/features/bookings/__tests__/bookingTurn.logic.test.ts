import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptingParty } from "../bookingTurn.logic";
import type { BookingData } from "../types";

const booking = (o: {
  status: string;
  price?: number;
  last?: "organizer" | "vendor";
}): BookingData =>
  ({
    status: o.status,
    payment: { totalAmount: o.price ?? 0 },
    quote: { negotiation: o.last ? [{ from: o.last, message: "", timestamp: new Date() }] : [] },
  }) as unknown as BookingData;

test("an unpriced request cannot be accepted by anyone", () => {
  assert.equal(acceptingParty(booking({ status: "quote_requested" })), null);
  assert.equal(acceptingParty(booking({ status: "quote_sent", price: 0 })), null);
});

test("vendor's priced quote → only the organizer accepts", () => {
  assert.equal(acceptingParty(booking({ status: "quote_sent", price: 150000 })), "organizer");
  assert.equal(
    acceptingParty(booking({ status: "quote_sent", price: 150000, last: "vendor" })),
    "organizer",
  );
});

test("organizer's counter on the table → only the vendor accepts", () => {
  assert.equal(
    acceptingParty(booking({ status: "quote_sent", price: 120000, last: "organizer" })),
    "vendor",
  );
});

test("decided bookings cannot be accepted again", () => {
  for (const status of ["quote_accepted", "confirmed", "completed", "cancelled"]) {
    assert.equal(acceptingParty(booking({ status, price: 1000 })), null);
  }
});
