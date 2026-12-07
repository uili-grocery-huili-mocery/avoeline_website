import "@/src/test/placeholderSupabaseEnv";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { currentBearerUser, runAsBearer, verifyBearer } from "@/src/features/auth/bearerActor";

describe("mobile API bearer auth", () => {
  it("rejects a missing or malformed Authorization header without calling Supabase", async () => {
    assert.equal(await verifyBearer(null), null);
    assert.equal(await verifyBearer(""), null);
    assert.equal(await verifyBearer("Basic abc"), null);
    assert.equal(await verifyBearer("Bearer "), null);
    assert.equal(await verifyBearer(`Bearer ${"x".repeat(5000)}`), null);
  });

  it("keeps the bearer user scoped to its own request", async () => {
    assert.equal(currentBearerUser(), null);
    const a = { userId: "a", email: "a@x.com", emailConfirmed: true };
    const b = { userId: "b", email: "b@x.com", emailConfirmed: false };
    const [ra, rb] = await Promise.all([
      runAsBearer(a, async () => {
        await new Promise((r) => setTimeout(r, 5));
        return currentBearerUser()?.userId;
      }),
      runAsBearer(b, async () => currentBearerUser()?.userId),
    ]);
    assert.equal(ra, "a");
    assert.equal(rb, "b");
    assert.equal(currentBearerUser(), null);
  });
});
