import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  collectImageRefs,
  mediaBackupState,
  parsePublicStorageUrl,
} from "../publicImageRefs.logic";

const SB = "https://abc.supabase.co";

describe("S9 public image refs for Drive backup", () => {
  it("parses our own public bucket URLs only", () => {
    assert.deepEqual(
      parsePublicStorageUrl(`${SB}/storage/v1/object/public/media/banners/o1/f-a%20b.webp`, SB),
      {
        key: "media/banners/o1/f-a b.webp",
        bucket: "media",
        path: "banners/o1/f-a b.webp",
        name: "f-a b.webp",
      },
    );
    assert.equal(
      parsePublicStorageUrl("https://evil.example/storage/v1/object/public/media/x.png", SB),
      null,
    );
    assert.equal(
      parsePublicStorageUrl(`${SB}/storage/v1/object/public/tenant-files/x.png`, SB),
      null,
    );
    assert.equal(parsePublicStorageUrl(`${SB}/storage/v1/object/sign/media/x.png`, SB), null);
    assert.equal(parsePublicStorageUrl("not a url", SB), null);
  });

  it("dedupes refs", () => {
    const u = `${SB}/storage/v1/object/public/sponsor-logos/sponsors/o/l.png`;
    assert.equal(collectImageRefs([u, u, null, ""], SB).length, 1);
  });

  it("separates copied keys from this job's failures", () => {
    const s = mediaBackupState(
      [
        { id: "j1", media_paths: ["media/a.png", "!j1:media/b.png"] },
        { id: "j2", media_paths: ["!j2:media/c.png"] },
      ],
      "j2",
    );
    assert.deepEqual([...s.done], ["media/a.png"]);
    assert.deepEqual([...s.failedThisJob], ["media/c.png"]);
  });
});
