import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { oauthRoleUpgrade } from "@/src/features/auth/oauthRoleUpgrade.logic";

const incomplete = {
  currentType: "attendee",
  setupComplete: false,
  onboardingStatus: "incomplete",
};
const complete = { currentType: "attendee", setupComplete: true, onboardingStatus: "complete" };

describe("oauthRoleUpgrade", () => {
  it("upgrades an incomplete attendee from the signup intent cookie alone", () => {
    assert.equal(
      oauthRoleUpgrade({ ...incomplete, queryRole: null, preferredRole: "organizer" }),
      "organizer",
    );
    assert.equal(
      oauthRoleUpgrade({ ...incomplete, queryRole: "vendor", preferredRole: "vendor" }),
      "vendor",
    );
  });

  it("upgrades a completed attendee only with an explicit ?role= from signup", () => {
    assert.equal(
      oauthRoleUpgrade({ ...complete, queryRole: "organizer", preferredRole: "organizer" }),
      "organizer",
    );
    // Leftover cookie but plain sign-in (no ?role=) keeps the attendee account.
    assert.equal(
      oauthRoleUpgrade({ ...complete, queryRole: null, preferredRole: "organizer" }),
      null,
    );
  });

  it("treats onboarding_status=complete as complete even if setup flag lags", () => {
    assert.equal(
      oauthRoleUpgrade({
        currentType: "attendee",
        setupComplete: false,
        onboardingStatus: "complete",
        queryRole: null,
        preferredRole: "vendor",
      }),
      null,
    );
  });

  it("never upgrades to attendee or unknown roles", () => {
    assert.equal(
      oauthRoleUpgrade({ ...incomplete, queryRole: "attendee", preferredRole: "attendee" }),
      null,
    );
    assert.equal(
      oauthRoleUpgrade({ ...complete, queryRole: "admin", preferredRole: "admin" }),
      null,
    );
  });

  it("leaves organizer and vendor accounts alone", () => {
    for (const currentType of ["organizer", "vendor", "admin"]) {
      assert.equal(
        oauthRoleUpgrade({
          currentType,
          setupComplete: true,
          onboardingStatus: "complete",
          queryRole: "vendor",
          preferredRole: "vendor",
        }),
        null,
      );
    }
  });
});
