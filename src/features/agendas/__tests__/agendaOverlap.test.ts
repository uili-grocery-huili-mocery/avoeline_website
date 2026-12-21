import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findAgendaOverlaps } from "../agendaOverlap";

const base = {
  id: "a",
  title: "Talk A",
  date: "2026-11-08",
  startTime: "10:00",
  endTime: "11:00",
  location: "Hall 1",
  speakerIds: ["s1"],
};

describe("findAgendaOverlaps", () => {
  it("warns on same location overlap", () => {
    const warnings = findAgendaOverlaps([base], {
      ...base,
      id: "b",
      title: "Talk B",
      startTime: "10:30",
      endTime: "11:30",
      speakerIds: ["s2"],
    });
    assert.equal(
      warnings.some((w) => w.kind === "location"),
      true,
    );
    assert.equal(
      warnings.some((w) => w.kind === "speaker"),
      false,
    );
  });

  it("warns on shared speaker overlap", () => {
    const warnings = findAgendaOverlaps([base], {
      ...base,
      id: "b",
      title: "Talk B",
      location: "Hall 2",
      startTime: "10:30",
      endTime: "11:30",
      speakerIds: ["s1"],
    });
    assert.equal(
      warnings.some((w) => w.kind === "speaker"),
      true,
    );
    assert.equal(
      warnings.some((w) => w.kind === "location"),
      false,
    );
  });

  it("ignores non-overlapping times", () => {
    const warnings = findAgendaOverlaps([base], {
      ...base,
      id: "b",
      startTime: "11:00",
      endTime: "12:00",
    });
    assert.equal(warnings.length, 0);
  });

  it("skips self when editing", () => {
    const warnings = findAgendaOverlaps([base], { ...base, title: "Renamed" });
    assert.equal(warnings.length, 0);
  });
});

describe("agendaSlotError (C-03 / C-04)", () => {
  const event = { startDate: "13/02/2027", endDate: "14/02/2027" };
  const keynote = {
    id: "k",
    title: "Keynote",
    date: "13 Feb 2027",
    startTime: "9:20 AM",
    endTime: "10:00 AM",
    location: "Main Hall",
    speakerIds: ["s1"],
  };
  const cand = { ...keynote, id: "", title: "New", speakerIds: [] as string[] };

  it("rejects a date outside the event", async () => {
    const { agendaSlotError } = await import("../agendaOverlap");
    assert.match(
      agendaSlotError({ ...cand, date: "2027-02-15" }, [], event) || "",
      /after the event/,
    );
    assert.match(
      agendaSlotError({ ...cand, date: "2027-02-12" }, [], event) || "",
      /before the event/,
    );
    assert.equal(agendaSlotError({ ...cand, date: "2027-02-14" }, [], event), null);
  });

  it("rejects the same location at the same time across date/clock formats", async () => {
    const { agendaSlotError } = await import("../agendaOverlap");
    const err = agendaSlotError(
      { ...cand, date: "2027-02-13", startTime: "09:30", endTime: "10:30" },
      [keynote],
      event,
    );
    assert.match(err || "", /Keynote/);
    assert.equal(
      agendaSlotError(
        { ...cand, date: "2027-02-13", startTime: "10:00", endTime: "11:00" },
        [keynote],
        event,
      ),
      null,
    );
  });

  it("rejects end before start", async () => {
    const { agendaSlotError } = await import("../agendaOverlap");
    assert.match(
      agendaSlotError(
        { ...cand, date: "2027-02-13", startTime: "11:00", endTime: "10:00" },
        [],
        event,
      ) || "",
      /after the start/,
    );
  });
});
