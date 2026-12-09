import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mapWithConcurrency } from "../concurrency";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("mapWithConcurrency", () => {
  it("keeps order and never exceeds the limit", async () => {
    let active = 0;
    let peak = 0;
    const out = await mapWithConcurrency([5, 1, 4, 2, 3, 6, 1, 2], 3, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await sleep(n);
      active--;
      return n * 10;
    });
    assert.deepEqual(out, [50, 10, 40, 20, 30, 60, 10, 20]);
    assert.ok(peak <= 3, `peak ${peak}`);
  });

  it("rejects with the first error and stops starting new work", async () => {
    let started = 0;
    await assert.rejects(
      mapWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (n) => {
        started++;
        await sleep(1);
        if (n === 2) throw new Error("boom");
        return n;
      }),
      /boom/,
    );
    assert.ok(started < 6, `started ${started}`);
  });

  it("handles empty input and odd limits", async () => {
    assert.deepEqual(await mapWithConcurrency([], 4, async () => 1), []);
    assert.deepEqual(await mapWithConcurrency([1, 2], 0, async (n) => n), [1, 2]);
  });
});
