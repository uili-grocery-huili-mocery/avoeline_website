import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatBytes,
  storageLimitBytes,
  usagePercent,
} from "@/src/features/files/storageQuota.logic";
import { evaluateLimit } from "@/src/features/plans/planLimits.logic";

describe("storageLimitBytes", () => {
  it("MB → bytes; null is unlimited", () => {
    assert.equal(storageLimitBytes(500), 500 * 1024 * 1024);
    assert.equal(storageLimitBytes(5120), 5 * 1024 * 1024 * 1024);
    assert.equal(storageLimitBytes(null), null);
    assert.equal(storageLimitBytes(-1), null);
  });
});

describe("formatBytes", () => {
  it("formats human sizes", () => {
    assert.equal(formatBytes(0), "0 B");
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(1536), "1.5 KB");
    assert.equal(formatBytes(5 * 1024 * 1024 * 1024), "5 GB");
    assert.equal(formatBytes(1.25 * 1024 * 1024), "1.3 MB");
  });
});

describe("usagePercent", () => {
  it("clamps 0–100, null when unlimited", () => {
    assert.equal(usagePercent(50, 100), 50);
    assert.equal(usagePercent(150, 100), 100);
    assert.equal(usagePercent(10, null), null);
    assert.equal(usagePercent(1, 0), 100);
  });
});

describe("storage quota decision (bytes)", () => {
  const limit = storageLimitBytes(500)!;
  it("enforce refuses an upload that would cross the quota", () => {
    assert.equal(
      evaluateLimit({ limit, current: limit - 10, adding: 10, mode: "enforce" }).allowed,
      true,
    );
    assert.equal(
      evaluateLimit({ limit, current: limit - 10, adding: 11, mode: "enforce" }).allowed,
      false,
    );
  });
  it("warn lets it through but flags it", () => {
    const d = evaluateLimit({ limit, current: limit, adding: 1, mode: "warn" });
    assert.deepEqual([d.allowed, d.over], [true, true]);
  });
});
