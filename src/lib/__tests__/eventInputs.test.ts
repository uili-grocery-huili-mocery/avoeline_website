import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fromEventLocalInput, resolveIanaTimeZone, toEventLocalInput } from "../datetime";
import { competitionDatesFromForm } from "../../features/hackathon/competitionDates";
import { activeTicketDeal, withGeneralTier } from "../ticketPricing";

describe("resolveIanaTimeZone", () => {
  it("keeps valid IANA zones", () => {
    assert.equal(resolveIanaTimeZone("Asia/Karachi"), "Asia/Karachi");
    assert.equal(resolveIanaTimeZone("Europe/London"), "Europe/London");
  });

  it("maps the old event wizard labels", () => {
    assert.equal(resolveIanaTimeZone("Pakistan Standard Time (PKT, UTC+5)"), "Asia/Karachi");
    assert.equal(resolveIanaTimeZone("Pacific Daylight Time (PDT, UTC-7)"), "America/Los_Angeles");
    assert.equal(resolveIanaTimeZone("Eastern Daylight Time (EDT, UTC-4)"), "America/New_York");
    assert.equal(resolveIanaTimeZone("Greenwich Mean Time (GMT, UTC+0)"), "UTC");
    assert.equal(resolveIanaTimeZone("Central European Time (CET, UTC+1)"), "Europe/Berlin");
  });

  it("falls back to a fixed offset, then UTC", () => {
    assert.equal(resolveIanaTimeZone("Somewhere (UTC+3)"), "Etc/GMT-3");
    assert.equal(resolveIanaTimeZone("nonsense"), "UTC");
    assert.equal(resolveIanaTimeZone(""), "UTC");
    assert.equal(resolveIanaTimeZone(null), "UTC");
  });
});

describe("time conversion with a stored wizard label (H-01 / H-02)", () => {
  const label = "Pakistan Standard Time (PKT, UTC+5)";

  it("does not throw and converts in Pakistan time", () => {
    assert.equal(fromEventLocalInput("2027-02-28T23:59", label), "2027-02-28T18:59:00.000Z");
    assert.equal(toEventLocalInput("2027-02-28T18:59:00.000Z", label), "2027-02-28T23:59");
  });

  it("competition registration close builds a UTC ISO value", () => {
    const dates = competitionDatesFromForm({ registrationClosesAt: "2027-02-20T10:00" }, label);
    assert.equal(dates.registrationClosesAt, "2027-02-20T05:00:00.000Z");
  });
});

describe("registration open / close bounds (C-11)", () => {
  it("a date-only close lasts to the end of that day in the event timezone", async () => {
    const { registrationBoundIso } = await import("../registrationState");
    assert.equal(
      registrationBoundIso("2027-02-10", "end", "Asia/Karachi"),
      "2027-02-10T18:59:59.000Z",
    );
    // Legacy stored display date: used to be midnight UTC (a day early).
    assert.equal(
      registrationBoundIso("10 Feb 2027", "end", "Asia/Karachi"),
      "2027-02-10T18:59:59.000Z",
    );
  });

  it("keeps an explicit time and formats it", async () => {
    const { registrationBoundIso, formatRegistrationBound } = await import("../registrationState");
    assert.equal(
      registrationBoundIso("2026-12-19T09:00", "start", "Asia/Karachi"),
      "2026-12-19T04:00:00.000Z",
    );
    assert.equal(
      formatRegistrationBound("2027-02-10T23:59", "end", "Asia/Karachi"),
      "10 Feb 2027, 11:59 PM",
    );
    assert.equal(formatRegistrationBound("2027-02-10", "end", "Asia/Karachi"), "10 Feb 2027");
  });
});

const make = (price: number) => ({ name: "General", price, availableUntil: "" });

describe("withGeneralTier", () => {
  it("adds General at the base price next to an Early Bird tier", () => {
    const tiers = withGeneralTier(
      [{ name: "Early Bird", price: 3500, availableUntil: "2027-01-10" }],
      5000,
      make,
    );
    assert.deepEqual(
      tiers.map((t) => [t.name, t.price]),
      [
        ["General", 5000],
        ["Early Bird", 3500],
      ],
    );
  });

  it("does not duplicate an existing General tier or add one without a base price", () => {
    const own = [{ name: "general", price: 4000, availableUntil: "" }];
    assert.equal(withGeneralTier(own, 5000, make).length, 1);
    assert.equal(
      withGeneralTier([{ name: "VIP", price: 9000, availableUntil: "" }], 0, make).length,
      1,
    );
  });
});

describe("activeTicketDeal", () => {
  const now = new Date(2026, 11, 20);
  it("returns the Early Bird price and end date while it runs", () => {
    assert.deepEqual(
      activeTicketDeal(
        5000,
        [{ name: "Early Bird", price: 3500, availableUntil: "10 Jan 2027" }],
        now,
      ),
      { name: "Early Bird", price: 3500, until: "2027-01-10" },
    );
  });

  it("ignores ended, pricier or open-ended tiers", () => {
    assert.equal(
      activeTicketDeal(5000, [{ name: "EB", price: 3500, availableUntil: "2026-12-01" }], now),
      null,
    );
    assert.equal(
      activeTicketDeal(5000, [{ name: "VIP", price: 9000, availableUntil: "2027-01-10" }], now),
      null,
    );
    assert.equal(
      activeTicketDeal(5000, [{ name: "Student", price: 2000, availableUntil: "" }], now),
      null,
    );
    assert.equal(
      activeTicketDeal(0, [{ name: "EB", price: 3500, availableUntil: "2027-01-10" }], now),
      null,
    );
  });
});
