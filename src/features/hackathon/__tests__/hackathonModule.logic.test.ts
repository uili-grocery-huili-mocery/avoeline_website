import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { legacyHackathonGuess, resolveHackathonFlag } from "../hackathonFlag.logic";
import { eventIsLiveNow } from "../liveEvent.logic";
import {
  ASSIGN_MAX_PER_RUN,
  assignable,
  distinctAnswers,
  normalizeAnswer,
  planCompetitionAssignment,
  type AssignCandidate,
} from "../assignCompetitions.logic";

describe("hackathon flag (P11)", () => {
  it("event_modules row wins over everything", () => {
    assert.equal(
      resolveHackathonFlag({ moduleRow: { enabled: false }, eventFormatId: "hackathon" }),
      false,
    );
    assert.equal(resolveHackathonFlag({ moduleRow: { enabled: true }, mirror: false }), true);
    assert.equal(resolveHackathonFlag({ moduleRow: { enabled: null } }), true);
  });

  it("mirror column is authoritative when present", () => {
    assert.equal(resolveHackathonFlag({ mirror: false, eventFormatId: "hackathon" }), false);
    assert.equal(resolveHackathonFlag({ mirror: true, eventFormatId: "conference" }), true);
  });

  it("legacy guess uses format, type or competitions — never the title", () => {
    assert.equal(legacyHackathonGuess({ eventFormatId: "Hackathon" }), true);
    assert.equal(legacyHackathonGuess({ eventType: "student-hackathon" }), true);
    assert.equal(legacyHackathonGuess({ hasTracks: true }), true);
    assert.equal(legacyHackathonGuess({ eventFormatId: "conference" }), false);
    // A title like "Not a Hackathon Gala" is not an input at all.
    assert.equal(resolveHackathonFlag({}), false);
  });
});

const people: AssignCandidate[] = [
  { registrationId: "a", status: "confirmed", hackathonTrackId: null, answers: { track: "Web " } },
  { registrationId: "b", status: "confirmed", hackathonTrackId: null, answers: { track: "web" } },
  { registrationId: "c", status: "pending", hackathonTrackId: "t2", answers: { track: "AI" } },
  { registrationId: "d", status: "cancelled", hackathonTrackId: null, answers: { track: "AI" } },
  { registrationId: "e", status: "confirmed", hackathonTrackId: null, answers: { track: "AI" } },
  { registrationId: "f", status: "confirmed", hackathonTrackId: null, answers: {} },
];
const tracks = new Set(["t1", "t2"]);

describe("assign to competitions (P11)", () => {
  it("normalizes answers", () => {
    assert.equal(normalizeAnswer("  Web   Dev "), "web dev");
    assert.equal(normalizeAnswer(true), "yes");
    assert.equal(normalizeAnswer(undefined), "");
  });

  it("assignable excludes teamed and inactive people", () => {
    const ids = assignable(people, new Set(["e"])).map((p) => p.registrationId);
    assert.deepEqual(ids, ["a", "b", "c", "f"]);
  });

  it("distinct answers merge case/spacing and sort by count", () => {
    const out = distinctAnswers(people, "track");
    assert.deepEqual(
      out.map((a) => [a.value, a.count]),
      [
        ["ai", 3],
        ["web", 2],
      ],
    );
  });

  it("manual mode reports why people were skipped", () => {
    const plan = planCompetitionAssignment(
      people,
      new Set(["e"]),
      { mode: "manual", registrationIds: ["a", "c", "d", "e", "zzz", "a"], trackId: "t2" },
      tracks,
    );
    assert.deepEqual(plan.assign, [{ registrationId: "a", trackId: "t2" }]);
    assert.deepEqual(
      plan.skipped.map((s) => [s.registrationId, s.reason]),
      [
        ["c", "same"],
        ["d", "status"],
        ["e", "team"],
        ["zzz", "unknown"],
      ],
    );
  });

  it("answer mode routes by normalized answer and ignores unknown tracks", () => {
    const plan = planCompetitionAssignment(
      people,
      new Set(),
      { mode: "answer", fieldId: "track", map: { web: "t1", ai: "t2" } },
      tracks,
    );
    assert.deepEqual(
      plan.assign.map((a) => [a.registrationId, a.trackId]),
      [
        ["a", "t1"],
        ["b", "t1"],
        ["e", "t2"],
      ],
    );
    const bogus = planCompetitionAssignment(
      people,
      new Set(),
      { mode: "manual", registrationIds: ["a"], trackId: "nope" },
      tracks,
    );
    assert.equal(bogus.assign.length, 0);
    assert.equal(bogus.skipped[0]!.reason, "no_rule");
  });

  it("caps one run", () => {
    const many: AssignCandidate[] = Array.from({ length: ASSIGN_MAX_PER_RUN + 3 }, (_, i) => ({
      registrationId: `r${i}`,
      status: "confirmed",
      hackathonTrackId: null,
      answers: { x: "yes" },
    }));
    const plan = planCompetitionAssignment(
      many,
      new Set(),
      { mode: "answer", fieldId: "x", map: { yes: "t1" } },
      tracks,
    );
    assert.equal(plan.assign.length, ASSIGN_MAX_PER_RUN);
    assert.equal(plan.overLimit, 3);
  });
});

describe("live event keeps working after a lapse (doc 30 §4.5, test 7)", () => {
  const at = (iso: string) => new Date(iso).getTime();
  it("is live from the first day's start to the last day's end in the event timezone", () => {
    // Karachi is UTC+5: 1 Mar 00:00 PKT = 28 Feb 19:00 UTC; 2 Mar 23:59 PKT ≈ 2 Mar 18:59 UTC.
    assert.equal(
      eventIsLiveNow("2027-03-01", "2027-03-02", "Asia/Karachi", at("2027-03-01T10:00:00Z")),
      true,
    );
    assert.equal(
      eventIsLiveNow("2027-03-01", "2027-03-02", "Asia/Karachi", at("2027-02-28T19:30:00Z")),
      true,
    );
    assert.equal(
      eventIsLiveNow("2027-03-01", "2027-03-02", "Asia/Karachi", at("2027-02-28T18:00:00Z")),
      false,
    );
    assert.equal(
      eventIsLiveNow("2027-03-01", "2027-03-02", "Asia/Karachi", at("2027-03-02T20:00:00Z")),
      false,
    );
  });
  it("one-day events use the start date as the end; no start means not live", () => {
    assert.equal(
      eventIsLiveNow("2027-03-01", null, "Asia/Karachi", at("2027-03-01T12:00:00Z")),
      true,
    );
    assert.equal(
      eventIsLiveNow(null, "2027-03-01", "Asia/Karachi", at("2027-03-01T12:00:00Z")),
      false,
    );
  });
});
