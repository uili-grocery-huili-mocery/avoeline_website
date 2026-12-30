import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAttendanceReport, dayInZone, hourInZone } from "@/src/lib/attendance.logic";
import {
  badgeGrid,
  badgeOrganization,
  badgeRole,
  guestListHtml,
  sortGuests,
  tierColor,
} from "@/src/lib/guestBadges.logic";
import {
  allowedEdits,
  parseSelfService,
  selfServiceLocked,
  ticketTransferBlock,
  transferBlockReason,
} from "@/src/lib/selfService.logic";
import { registrantIdentity } from "../registrantIdentity";
import {
  approveDisabledReason,
  paymentProofPlatformUrl,
  storedFileIdFromProofPath,
} from "../approveDisabledReason";
import { importAttendeesAllowed, PAID_IMPORT_TOOLTIP } from "../importGate";
import { attendeeColumns } from "@/src/features/exports/eventSheets";
import { registrationMatchesFilters, readRosterFilters } from "../roster";
import type { Registration } from "@/src/services/models/reg.type";

function bareReg(
  partial: Partial<Registration> & { attendee?: Registration["attendee"] },
): Registration {
  return {
    registrationId: "11111111-1111-1111-1111-111111111111",
    eventId: "22222222-2222-2222-2222-222222222222",
    userId: "33333333-3333-3333-3333-333333333333",
    status: "pending",
    attendee: { name: "", email: "", phone: "" },
    payment: { paymentStatus: "pending", amountPaid: 0, currency: "PKR", paymentMethod: "bank" },
    checkIn: { checkedIn: false },
    customResponses: {},
    statusHistory: [],
    createdAt: new Date().toISOString(),
    ...partial,
  } as Registration;
}

describe("N5 registrantIdentity", () => {
  it("prefers registration snapshot over linked organizer account", () => {
    const reg = bareReg({
      attendee: { name: "Registrant Snap", email: "snap@example.com", phone: "111" },
    });
    const user = {
      email: "organizer@example.com",
      profile: { fullName: "Organizer Account", phoneNumber: "999" },
    };
    const id = registrantIdentity(reg, user as never);
    assert.equal(id.name, "Registrant Snap");
    assert.equal(id.email, "snap@example.com");
    assert.equal(id.phone, "111");
  });

  it("falls back to user when snapshot fields are empty", () => {
    const reg = bareReg({ attendee: { name: "", email: "", phone: "" } });
    const user = {
      email: "organizer@example.com",
      profile: { fullName: "Organizer Account", phoneNumber: "999" },
    };
    const id = registrantIdentity(reg, user as never);
    assert.equal(id.name, "Organizer Account");
    assert.equal(id.email, "organizer@example.com");
    assert.equal(id.phone, "999");
  });
});

describe("N5 approveDisabledReason", () => {
  it("blocks paid pending without proof", () => {
    assert.equal(
      approveDisabledReason({
        isPaid: true,
        status: "pending",
        proofPath: "",
        paymentStatus: "pending",
      }),
      "No payment proof yet",
    );
  });

  it("allows free pending and paid with proof", () => {
    assert.equal(
      approveDisabledReason({
        isPaid: false,
        status: "pending",
        proofPath: "",
        paymentStatus: "pending",
      }),
      null,
    );
    assert.equal(
      approveDisabledReason({
        isPaid: true,
        status: "pending",
        proofPath: "file:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        paymentStatus: "pending",
      }),
      null,
    );
  });
});

describe("N5 payment proof URLs", () => {
  it("builds /api/files/{id} for file: refs", () => {
    const id = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
    assert.equal(paymentProofPlatformUrl(`file:${id}`), `/api/files/${id}`);
    assert.equal(storedFileIdFromProofPath(`file:${id}`), id);
    assert.equal(storedFileIdFromProofPath(`/api/files/${id}`), id);
  });
});

describe("N5 import gate", () => {
  it("allows free and paid events (paid needs confirmation in the panel)", () => {
    assert.equal(importAttendeesAllowed(true), true);
    assert.equal(importAttendeesAllowed(false), true);
    assert.match(PAID_IMPORT_TOOLTIP, /already paid/i);
  });
});

describe("N5 export columns", () => {
  it("includes ticket and proof URL headers", () => {
    const cols = attendeeColumns([]);
    const headers = cols.map((c) => c.header);
    assert.ok(headers.includes("Short code"));
    assert.ok(headers.includes("Ticket URL"));
    assert.ok(headers.includes("Payment proof (platform)"));
    assert.ok(headers.includes("Payment proof (Drive)"));
  });
});

describe("N5 roster short code search", () => {
  it("matches short code needles", () => {
    const filters = readRosterFilters(new URLSearchParams("q=AB12CD"));
    const row = {
      register: bareReg({
        shortCode: "AB12CD",
        attendee: { name: "X", email: "x@y.z", phone: "" },
      }),
      user: undefined,
    };
    assert.equal(registrationMatchesFilters(row, filters), true);
  });
});

describe("F11 attendance report", () => {
  it("days and hours follow the event timezone (PKT falls back to Karachi)", () => {
    assert.equal(dayInZone("2027-01-03T20:30:00Z", "Asia/Karachi"), "2027-01-04");
    assert.equal(dayInZone("2027-01-03T20:30:00Z", "PKT"), "2027-01-04");
    assert.equal(hourInZone("2027-01-03T04:15:00Z", "Asia/Karachi"), 9);
  });
  it("counts sign-ups, check-ins and no-shows by tier; one check-in per person per day", () => {
    const r = buildAttendanceReport({
      timeZone: "Asia/Karachi",
      regs: [
        { id: "a", tier: "VIP", status: "confirmed", checkedIn: true },
        { id: "b", tier: "VIP", status: "confirmed", checkedIn: false },
        { id: "c", tier: "General", status: "pending", checkedIn: false },
        { id: "d", tier: "General", status: "cancelled", checkedIn: false },
        { id: "e", tier: "General", status: "waitlisted", checkedIn: false },
      ],
      logs: [
        { registrationId: "a", day: "2027-01-03", at: "2027-01-03T04:10:00Z" },
        { registrationId: "a", day: "2027-01-04", at: "2027-01-04T05:10:00Z" },
        { registrationId: "c", day: "2027-01-04", at: "2027-01-04T05:40:00Z" },
        { registrationId: "d", day: "2027-01-04", at: "2027-01-04T05:50:00Z" },
      ],
    });
    assert.deepEqual(r.totals, { signups: 3, checkedIn: 2, noShows: 1 });
    assert.deepEqual(
      r.byTier.find((t) => t.tier === "VIP"),
      { tier: "VIP", signups: 2, checkedIn: 1, noShows: 1 },
    );
    assert.equal(r.days.length, 2);
    assert.equal(r.days[1].checkedIn, 2, "cancelled d is not counted");
    assert.deepEqual(r.days[1].byHour, [{ hour: 10, count: 2 }]);
  });
});

describe("F8 guest list and badges", () => {
  it("A to Z, organization and role lines, stable tier colours", () => {
    const sorted = sortGuests([
      { name: "zara", shortCode: "AVO-2" },
      { name: "Ali", shortCode: "AVO-1" },
      { name: "ádil", shortCode: "AVO-3" },
    ]);
    assert.deepEqual(
      sorted.map((s) => s.name),
      ["ádil", "Ali", "zara"],
    );
    assert.equal(badgeOrganization({ shirt: "M", University: "UMT" }), "UMT");
    assert.equal(badgeOrganization({}), "");
    assert.equal(badgeRole({ hackathonRole: "team_lead", tier: "VIP" }), "Team lead");
    assert.equal(badgeRole({ hackathonRole: null, tier: "VIP" }), "VIP");
    assert.equal(tierColor("B", ["A", "B"], ["#111111", "#222222"]), "#222222");
  });
  it("A6 is one badge a page; 8 on A4 fills the page in 2 columns and 4 rows", () => {
    assert.equal(badgeGrid("a6").boxes.length, 1);
    const g = badgeGrid("a4x8");
    assert.equal(g.boxes.length, 8);
    assert.ok(Math.abs(g.boxes[7].x + g.boxes[7].width - g.page.width) < 0.01);
    assert.equal(g.boxes[7].y, 0);
  });
  it("the printable list escapes names and has a tick box per person", () => {
    const html = guestListHtml({
      eventTitle: "Summit <b>",
      rows: [
        {
          id: "1",
          name: "<script>x</script>",
          shortCode: "AVO-1",
          tier: "VIP",
          payment: "paid",
          status: "confirmed",
          answers: {},
        },
      ],
      colors: { ink: "#000000", soft: "#555555", line: "#dddddd", paper: "#ffffff" },
    });
    assert.ok(!html.includes("<script>x"));
    assert.ok(html.includes("&lt;script&gt;"));
    assert.ok(html.includes('class="box"'));
  });
});

describe("F7 edit my details and pass on my ticket", () => {
  const s = parseSelfService({
    editableKeys: ["phone", "university", "email", "bad key"],
    transfers: true,
  });
  it("never lets name/email be edited here and keeps only allowed keys", () => {
    assert.deepEqual(s.editableKeys, ["phone", "university"]);
    assert.deepEqual(allowedEdits(s, { university: "  UMT ", email: "x@y.z", other: "no" }), {
      university: "UMT",
    });
  });
  it("is off by default; the lock date closes it", () => {
    const off = parseSelfService(undefined);
    assert.equal(off.transfers, false);
    assert.equal(off.allowTeams, false);
    assert.equal(selfServiceLocked({ ...s, lockAt: "2020-01-01T00:00:00Z" }), true);
  });
  it("checked-in, waitlisted and team places cannot be passed on (teams only when allowed)", () => {
    const base = { settings: s, status: "confirmed", checkedIn: false, inTeam: false };
    assert.equal(ticketTransferBlock(base), null);
    assert.match(String(ticketTransferBlock({ ...base, checkedIn: true })), /checked-in/);
    assert.match(String(ticketTransferBlock({ ...base, status: "waitlisted" })), /holds a place/);
    assert.match(String(ticketTransferBlock({ ...base, inTeam: true })), /Team/);
    assert.equal(
      ticketTransferBlock({ ...base, inTeam: true, settings: { ...s, allowTeams: true } }),
      null,
    );
    assert.match(
      String(transferBlockReason({ ...base, currentEmail: "a@b.co", newEmail: "A@B.co" })),
      /already/,
    );
    assert.equal(
      transferBlockReason({ ...base, currentEmail: "a@b.co", newEmail: "c@d.co" }),
      null,
    );
  });
});
