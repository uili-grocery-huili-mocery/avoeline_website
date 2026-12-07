/**
 * S9 · Public images an event uses (banner, gallery, speaker photos, sponsor and
 * partner logos, competition images) are stored as public Supabase URLs. For
 * "Back up to my Drive" we turn them back into bucket + path — only for our own
 * project's public buckets, never an arbitrary URL.
 */

export const BACKUP_IMAGE_BUCKETS = new Set(["media", "sponsor-logos"]);

export type PublicImageRef = { key: string; bucket: string; path: string; name: string };

export function parsePublicStorageUrl(
  raw: string | null | undefined,
  supabaseUrl: string,
): PublicImageRef | null {
  const value = String(raw || "").trim();
  if (!value || !supabaseUrl) return null;
  let url: URL;
  let base: URL;
  try {
    url = new URL(value);
    base = new URL(supabaseUrl);
  } catch {
    return null;
  }
  if (url.origin !== base.origin) return null;
  const m = /^\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/.exec(url.pathname);
  if (!m) return null;
  const bucket = decodeURIComponent(m[1]!);
  const path = decodeURIComponent(m[2]!);
  if (!BACKUP_IMAGE_BUCKETS.has(bucket) || path.includes("..")) return null;
  const name = path.split("/").pop() || "image";
  return { key: `${bucket}/${path}`, bucket, path, name };
}

/** Unique refs from many URLs (first occurrence wins). */
export function collectImageRefs(
  urls: Array<string | null | undefined>,
  supabaseUrl: string,
): PublicImageRef[] {
  const seen = new Set<string>();
  const out: PublicImageRef[] = [];
  for (const u of urls) {
    const ref = parsePublicStorageUrl(u, supabaseUrl);
    if (!ref || seen.has(ref.key)) continue;
    seen.add(ref.key);
    out.push(ref);
  }
  return out;
}

/**
 * Backup bookkeeping in drive_backups.media_paths: "bucket/path" = copied,
 * "!jobId:bucket/path" = failed in that job (retried by a later job).
 */
export function mediaBackupState(
  jobs: Array<{ id: string; media_paths: string[] | null }>,
  currentJobId: string | null,
): { done: Set<string>; failedThisJob: Set<string> } {
  const done = new Set<string>();
  const failedThisJob = new Set<string>();
  for (const j of jobs) {
    for (const p of j.media_paths ?? []) {
      if (p.startsWith("!")) {
        const sep = p.indexOf(":");
        if (sep > 1 && p.slice(1, sep) === currentJobId) failedThisJob.add(p.slice(sep + 1));
      } else done.add(p);
    }
  }
  return { done, failedThisJob };
}
