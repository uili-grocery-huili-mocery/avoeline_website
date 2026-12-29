import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getRegistrationState } from "@/src/lib/registrationState";
import {
  dtoContainsForbiddenKey,
  filterPublicOrgCredits,
  resolveRegisterButtonState,
} from "../publicEvent.logic";
import type { PublicOrgCredit } from "../types";
import { EventModel } from "@/src/services/models/event.model";
import { COPY_PARTS, copyDayShift, copyTitle, parseCopyParts } from "../copyEvent.logic";

const base = {
  preview: false,
  requiresRegistration: true,
  lifecycle: "published" as const,
  registrationOpen: true,
  registrationOpenDate: "",
  seatsLeft: 10 as number | null,
  waitlistEnabled: false,
  hasTracks: false,
  openCompetitionCount: 0,
};

describe("resolveRegisterButtonState", () => {
  it("returns open when registration is available", () => {
    assert.equal(resolveRegisterButtonState(base), "open");
  });

  it("returns admin_preview for any staff preview (draft or published)", () => {
    assert.equal(
      resolveRegisterButtonState({ ...base, preview: true, lifecycle: "draft" }),
      "admin_preview",
    );
    assert.equal(
      resolveRegisterButtonState({ ...base, preview: true, lifecycle: "published" }),
      "admin_preview",
    );
  });

  it("returns no_registration when signup is not required", () => {
    assert.equal(
      resolveRegisterButtonState({ ...base, requiresRegistration: false }),
      "no_registration",
    );
  });

  it("returns ended for completed/cancelled/archived", () => {
    assert.equal(resolveRegisterButtonState({ ...base, lifecycle: "completed" }), "ended");
    assert.equal(resolveRegisterButtonState({ ...base, lifecycle: "cancelled" }), "ended");
    assert.equal(resolveRegisterButtonState({ ...base, lifecycle: "archived" }), "ended");
  });

  it("returns competitions_closed when all tracks are closed", () => {
    assert.equal(
      resolveRegisterButtonState({ ...base, hasTracks: true, openCompetitionCount: 0 }),
      "competitions_closed",
    );
  });

  it("returns opens_at when the open date is in the future", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    assert.equal(
      resolveRegisterButtonState({
        ...base,
        registrationOpenDate: "2026-07-01",
        registrationOpen: false,
        now,
      }),
      "opens_at",
    );
    assert.equal(
      getRegistrationState({
        event: {
          status: "published",
          requiresRegistration: true,
          registrationOpenDate: "2026-07-01",
          schedule: { timezone: "UTC" },
        },
        now,
        timezone: "UTC",
      }).state,
      "not_open",
    );
  });

  it("prefers opens_at / not_open over competitions_closed when hackathon open is in the future", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    assert.equal(
      resolveRegisterButtonState({
        ...base,
        hasTracks: true,
        openCompetitionCount: 0,
        registrationOpenDate: "2026-07-01",
        registrationOpen: false,
        now,
      }),
      "opens_at",
    );
    assert.equal(
      getRegistrationState({
        event: {
          status: "published",
          requiresRegistration: true,
          registrationOpenDate: "2026-07-01",
          hasCompetitions: true,
          schedule: { timezone: "UTC" },
        },
        competitions: [{ id: "c1", ended: true }],
        now,
        timezone: "UTC",
      }).state,
      "not_open",
    );
  });

  it("returns closed when the window is shut", () => {
    assert.equal(resolveRegisterButtonState({ ...base, registrationOpen: false }), "closed");
  });

  it("returns waitlist or sold_out when seats are gone", () => {
    assert.equal(
      resolveRegisterButtonState({ ...base, seatsLeft: 0, waitlistEnabled: true }),
      "waitlist",
    );
    assert.equal(
      resolveRegisterButtonState({ ...base, seatsLeft: 0, waitlistEnabled: false }),
      "sold_out",
    );
  });
});

describe("dtoContainsForbiddenKey", () => {
  it("passes a scrubbed public DTO", () => {
    const dto = {
      id: "e1",
      title: "Demo",
      organizerChip: { name: "Dept" },
      sponsors: [
        { id: "s1", name: "Acme", logoUrl: "", websiteUrl: "", tier: "Gold", type: "sponsor" },
      ],
      formFields: [{ key: "name", label: "Name" }],
    };
    assert.equal(dtoContainsForbiddenKey(dto), null);
  });

  it("flags nested forbidden keys", () => {
    assert.equal(
      dtoContainsForbiddenKey({ id: "e1", access: { accessCode: "secret" } }),
      "access.accessCode",
    );
    assert.equal(
      dtoContainsForbiddenKey({ sponsors: [{ name: "X", contractValue: 1000 }] }),
      "sponsors[0].contractValue",
    );
    assert.equal(dtoContainsForbiddenKey({ meetingPassword: "x" }), "meetingPassword");
    assert.equal(dtoContainsForbiddenKey({ promoHints: [{ scopeLabel: "x" }] }), "promoHints");
    assert.equal(dtoContainsForbiddenKey({ code: "SECRET10" }), "code");
  });

  it("excludes tasks, flags, hints and judge links from public DTO", () => {
    assert.equal(
      dtoContainsForbiddenKey({ competitions: [{ tasks: [] }] }),
      "competitions[0].tasks",
    );
    assert.equal(dtoContainsForbiddenKey({ flag: "secret" }), "flag");
    assert.equal(dtoContainsForbiddenKey({ hints: ["a"] }), "hints");
    assert.equal(dtoContainsForbiddenKey({ inviteToken: "abc" }), "inviteToken");
    assert.equal(dtoContainsForbiddenKey({ judgeLink: "/judge/x" }), "judgeLink");
  });
});

describe("filterPublicOrgCredits", () => {
  const orgs: PublicOrgCredit[] = [
    { id: "1", name: "S", logoUrl: "", websiteUrl: "", tier: "Gold", type: "sponsor" },
    { id: "2", name: "C", logoUrl: "", websiteUrl: "", tier: "", type: "collaborator" },
    { id: "3", name: "P", logoUrl: "", websiteUrl: "", tier: "", type: "partner" },
  ];

  it("hides all groups when toggles are off", () => {
    const out = filterPublicOrgCredits(orgs, {
      showSponsors: false,
      showCollaborators: false,
      showPartners: false,
    });
    assert.equal(out.sponsors.length, 0);
    assert.equal(out.collaborators.length, 0);
    assert.equal(out.partners.length, 0);
  });

  it("includes only toggled groups", () => {
    const out = filterPublicOrgCredits(orgs, {
      showSponsors: true,
      showCollaborators: false,
      showPartners: true,
    });
    assert.deepEqual(
      out.sponsors.map((o) => o.id),
      ["1"],
    );
    assert.equal(out.collaborators.length, 0);
    assert.deepEqual(
      out.partners.map((o) => o.id),
      ["3"],
    );
  });
});

// Found while building F9: rows read from Postgres carry total_seats, waitlist_enabled
// and requires_approval (plus extra.access), never the camelCase top-level fields, so
// capacityCount was 0 (uncapped) and the two flags were always false at registration.
describe("EventModel from a database row: capacity and access flags", () => {
  const row = (over: Record<string, unknown> = {}) =>
    EventModel.fromJson({ id: "e1", title: "T", total_seats: 120, ...over } as never);
  it("reads capacity from total_seats", () => {
    assert.equal(row().capacityCount, 120);
    assert.equal(row({ total_seats: 0 }).capacityCount, 0);
  });
  it("waitlist and approval follow the stored settings", () => {
    const on = row({ waitlist_enabled: true, requires_approval: true });
    assert.equal(on.waitlistEnabled, true);
    assert.equal(on.approvalRequired, true);
    const viaAccess = row({ access: { waitlistEnabled: true, requiresApproval: true } });
    assert.equal(viaAccess.waitlistEnabled, true);
    assert.equal(viaAccess.approvalRequired, true);
    const off = row();
    assert.equal(off.waitlistEnabled, false);
    assert.equal(off.approvalRequired, false);
  });
});

describe("F3 copy the whole event", () => {
  it("lists the nine parts from doc 30 and keeps only known ones, in order", () => {
    assert.equal(COPY_PARTS.length, 9);
    assert.deepEqual(parseCopyParts(["speakers", "tickets", "nope", "tickets"]), [
      "tickets",
      "speakers",
    ]);
    assert.deepEqual(parseCopyParts([]), []);
  });
  it("moves dates by whole days between the two start dates", () => {
    assert.equal(copyDayShift("2026-12-17", "2027-01-16"), 30);
    assert.equal(copyDayShift("2027-03-01", "2027-02-27"), -2);
    assert.equal(copyDayShift("2027-03-01", ""), 0);
    assert.equal(copyDayShift(null, "2027-03-01"), 0);
  });
  it("names the copy once", () => {
    assert.equal(copyTitle("Summit"), "Copy of Summit");
    assert.equal(copyTitle("Copy of Summit"), "Copy of Summit");
    assert.equal(copyTitle("  "), "Copy of Untitled event");
  });
});
