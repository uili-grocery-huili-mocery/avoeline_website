import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCountableView, isPrefetch } from "../pageViews.logic";
import { createZip, crc32, csv, csvRow } from "../zip";
import { deliveredBenefits, pickReportPhotos, sponsorReportRows } from "../sponsorReport.logic";
import {
  eventInstantIso,
  fromEventLocalInput,
  resolveIanaTimeZone,
  toEventLocalInput,
} from "../datetime";

describe("eventInstantIso (Event JSON-LD times)", () => {
  it("uses the event timezone, 24h or 12h clock", () => {
    assert.equal(
      eventInstantIso("2027-03-06", "09:00", "Asia/Karachi"),
      "2027-03-06T04:00:00.000Z",
    );
    assert.equal(
      eventInstantIso("2027-03-07", "9:00 PM", "Pakistan Standard Time (PKT, UTC+5)"),
      "2027-03-07T16:00:00.000Z",
    );
  });
  it("falls back to the date, or null without one", () => {
    assert.equal(eventInstantIso("2027-03-06", "", "Asia/Karachi"), "2027-03-06");
    assert.equal(eventInstantIso("", "09:00", "Asia/Karachi"), null);
  });
});
import { competitionDatesFromForm } from "../../features/hackathon/competitionDates";
import { activeTicketDeal, withGeneralTier } from "../ticketPricing";
import { findSlots, isSlug, isUuid, mayRedirect, replaceSlots } from "../readableUrls.logic";

const U = "561d94b1-5e3b-452a-9851-47d5eef38701";
const E = "7300c794-cf37-4f7d-83ff-9619cbe494a4";
const T = "22031952-badd-4193-8537-932c538a31b4";

describe("readable URLs", () => {
  it("finds the user, event and competition segments", () => {
    assert.deepEqual(
      findSlots(`/organizer/${U}/events/${E}/attendees`).map((s) => [s.index, s.kind]),
      [
        [1, "user"],
        [3, "event"],
      ],
    );
    assert.deepEqual(
      findSlots(`/events/codestorm-2027/tracks/${T}`).map((s) => [s.kind, s.value]),
      [
        ["event", "codestorm-2027"],
        ["track", T],
      ],
    );
    assert.equal(findSlots(`/vendor/${U}/quotes`)[0].kind, "user");
  });
  it("leaves static routes and other ids alone", () => {
    // /events/create is a page, not an event called "create".
    assert.deepEqual(
      findSlots(`/organizer/${U}/events/create`).map((s) => s.kind),
      ["user"],
    );
    assert.deepEqual(findSlots("/events"), []);
    // Ticket links keep their long random registration code.
    assert.deepEqual(
      findSlots(`/events/${E}/ticket/${T}`).map((s) => s.index),
      [1],
    );
    assert.deepEqual(findSlots("/admin/orgs/x"), []);
  });
  it("rebuilds paths; /e/ becomes /events/", () => {
    assert.equal(
      replaceSlots(
        `/organizer/${U}/events/${E}/attendees`,
        new Map([
          [1, "aroxes"],
          [3, "summit"],
        ]),
      ),
      "/organizer/aroxes/events/summit/attendees",
    );
    assert.equal(replaceSlots(`/e/${E}`, new Map([[1, "summit"]])), "/events/summit");
  });
  it("slug and id shapes, and only GET/HEAD redirect", () => {
    assert.equal(isUuid(E), true);
    assert.equal(isSlug("codestorm-hackathon-2027"), true);
    assert.equal(isSlug(E), false);
    assert.equal(isSlug("Bad Slug"), false);
    assert.equal(isSlug("create"), false);
    assert.equal(mayRedirect("GET"), true);
    assert.equal(mayRedirect("POST"), false);
  });
});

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

describe("F10 handover ZIP and safe CSV", () => {
  it("CRC32 matches the standard check value", () => {
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  });
  it("writes a valid stored ZIP with UTF-8 names", () => {
    const zip = createZip([
      { name: "a.csv", data: "x,y\r\n" },
      { name: "notes.txt", data: "محمد" },
    ]);
    const view = new DataView(zip.buffer);
    assert.equal(view.getUint32(0, true), 0x04034b50);
    assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
    assert.equal(view.getUint16(zip.length - 22 + 10, true), 2);
  });
  it("neutralises spreadsheet formulas and quotes commas", () => {
    assert.equal(csvRow(["=HYPERLINK(1)", "a,b", "ok"]), `'=HYPERLINK(1),"a,b",ok`);
    assert.ok(csv(["h"], [["v"]]).startsWith("\uFEFFh\r\n"));
  });
});

describe("F5 sponsor report", () => {
  const facts = {
    signups: 120,
    checkedIn: 90,
    pageViews: null,
    linkVisits: 0,
    benefits: [
      { label: "Logo placement", delivered: true },
      { label: "Booth", delivered: false },
    ],
  };
  it("never shows numbers that were not recorded", () => {
    assert.deepEqual(
      sponsorReportRows(facts).map((r) => r.label),
      ["Sign-ups", "People checked in"],
    );
    assert.equal(sponsorReportRows({ ...facts, pageViews: 300 }).length, 3);
  });
  it("claims only delivered benefits and only gallery photos", () => {
    assert.deepEqual(deliveredBenefits(facts), ["Logo placement"]);
    assert.deepEqual(pickReportPhotos(["a", "x", "a"], ["a", "b"]), ["a"]);
  });
});

describe("Event page views", () => {
  const chrome =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";
  it("counts real browsers only", () => {
    assert.equal(isCountableView({ userAgent: chrome, prefetch: false, preview: false }), true);
    assert.equal(
      isCountableView({ userAgent: chrome, prefetch: false, preview: true }),
      false,
      "organizer preview",
    );
    assert.equal(isCountableView({ userAgent: chrome, prefetch: true, preview: false }), false);
    for (const bot of [
      "Googlebot/2.1",
      "facebookexternalhit/1.1",
      "WhatsApp/2.23",
      "curl/8.4.0",
      "Mozilla/5.0 HeadlessChrome/120",
      "",
    ])
      assert.equal(
        isCountableView({ userAgent: bot, prefetch: false, preview: false }),
        false,
        bot,
      );
  });
  it("recognises prefetch headers", () => {
    const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
    assert.equal(isPrefetch(h({ "next-router-prefetch": "1" })), true);
    assert.equal(isPrefetch(h({ "sec-purpose": "prefetch;prerender" })), true);
    assert.equal(isPrefetch(h({})), false);
  });
});
