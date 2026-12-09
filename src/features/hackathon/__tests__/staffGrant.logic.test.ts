import { test } from "node:test";
import assert from "node:assert/strict";
import { grantAllowsCheckIn, tabAllowedByGrant, type StaffEventGrant } from "../staffGrant.logic";

const staff = (...pages: string[]): StaffEventGrant => ({
  isOwner: false,
  isStaff: true,
  pages: new Set(pages),
  trackIds: null,
});

test("check-in desk preset (check_in + events:view) may check in but not open Attendees", () => {
  const desk = staff("check_in", "events:view");
  assert.equal(grantAllowsCheckIn(desk), true);
  assert.equal(tabAllowedByGrant(desk, "attendees"), false);
  assert.equal(tabAllowedByGrant(desk, "overview"), true);
});

test("check_in alone allows check-in only", () => {
  const g = staff("check_in");
  assert.equal(grantAllowsCheckIn(g), true);
  assert.equal(tabAllowedByGrant(g, "overview"), false);
  assert.equal(tabAllowedByGrant(g, "expenses"), false);
});

test("Attendees access implies check-in", () => {
  assert.equal(grantAllowsCheckIn(staff("registrations:manage")), true);
});

test("other staff pages do not allow check-in", () => {
  assert.equal(grantAllowsCheckIn(staff("expenses:manage", "events:view")), false);
});

test("owner: everything; non-staff: no check-in", () => {
  const owner: StaffEventGrant = {
    isOwner: true,
    isStaff: false,
    pages: new Set(),
    trackIds: null,
  };
  assert.equal(grantAllowsCheckIn(owner), true);
  assert.equal(tabAllowedByGrant(owner, "expenses"), true);
  const none: StaffEventGrant = {
    isOwner: false,
    isStaff: false,
    pages: new Set(),
    trackIds: null,
  };
  assert.equal(grantAllowsCheckIn(none), false);
});
