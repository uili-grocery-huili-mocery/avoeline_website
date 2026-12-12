import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { selectAllPages } from "../pagedSelect";

function fakeTable(total: number) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const data = Array.from(
      { length: Math.max(0, Math.min(to, total - 1) - from + 1) },
      (_, i) => from + i,
    );
    return { data, error: null };
  };
  return { page, calls };
}

describe("selectAllPages", () => {
  it("reads past the first page (1,003 rows → 2 requests)", async () => {
    const t = fakeTable(1003);
    const rows = await selectAllPages(t.page);
    assert.equal(rows.length, 1003);
    assert.deepEqual(t.calls, [
      [0, 999],
      [1000, 1999],
    ]);
  });

  it("asks once more when the last page is exactly full", async () => {
    const t = fakeTable(4);
    const rows = await selectAllPages(t.page, 2);
    assert.deepEqual(rows, [0, 1, 2, 3]);
    assert.equal(t.calls.length, 3);
  });

  it("returns [] for an empty table and rethrows errors", async () => {
    assert.deepEqual(await selectAllPages(fakeTable(0).page), []);
    await assert.rejects(
      selectAllPages(async () => ({ data: null, error: new Error("boom") })),
      /boom/,
    );
  });
});
