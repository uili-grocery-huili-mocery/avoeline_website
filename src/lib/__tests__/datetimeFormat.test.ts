import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDate, formatDateMedium, formatDateTime } from "../datetime";

describe("formatDate", () => {
  it("writes the month as a word, so day and month can't be confused", () => {
    assert.equal(formatDate(new Date(2026, 11, 12)), "12 Dec 2026");
    assert.equal(formatDate(new Date(2026, 0, 5)), "5 Jan 2026");
  });

  it("reads stored DD/MM/YYYY and ISO dates", () => {
    assert.equal(formatDate("14/12/2026"), "14 Dec 2026");
    assert.equal(formatDate("2026-12-14"), "14 Dec 2026");
  });

  it("never prints a numeric date", () => {
    assert.doesNotMatch(formatDate(new Date(2026, 11, 12)), /\d{1,2}\/\d{1,2}\/\d{4}/);
  });

  it("returns a dash for empty input", () => {
    assert.equal(formatDate(null), "—");
    assert.equal(formatDate(""), "—");
  });
});

describe("formatDateTime / formatDateMedium", () => {
  it("adds a 12-hour time", () => {
    assert.equal(formatDateTime(new Date(2026, 11, 14, 17, 5)), "14 Dec 2026, 5:05 PM");
  });
  it("medium matches formatDate", () => {
    assert.equal(formatDateMedium(new Date(2026, 7, 2)), "2 Aug 2026");
  });
});
