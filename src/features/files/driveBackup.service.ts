import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { listConnections } from "@/src/features/connections/server/connections.service";
import { drivePut } from "./DriveStore";
import { supabaseDownload } from "./SupabaseStore";
import { folderKindForCategory } from "./promote";
import { mapStoredFileRow, updateStoredFile } from "./storedFiles.repo";
import type { StoredFileRow } from "./types";
import { collectImageRefs, mediaBackupState, type PublicImageRef } from "./publicImageRefs.logic";

/**
 * P6 "Back up to my Drive": copies an event's tenant-storage files into the
 * organizer's Drive (Avoeline / <Event> / Payment proofs · Certificates · Media ·
 * Exports · Submissions). Incremental — files already copied carry
 * `extra.driveBackup` and are skipped. Tenant storage stays the source of truth.
 */

export type DriveBackupJob = {
  id: string;
  organizer_id: string;
  event_id: string;
  status: "queued" | "running" | "done" | "failed";
  files_total: number;
  files_done: number;
  files_failed: number;
  last_error: string | null;
  created_at: string;
  finished_at: string | null;
};

const JOB_COLS =
  "id, organizer_id, event_id, status, files_total, files_done, files_failed, last_error, created_at, finished_at";

async function activeDriveConnectionId(organizerId: string): Promise<string | null> {
  const list = await listConnections({
    ownerType: "user",
    ownerId: organizerId,
    includeQuota: false,
  });
  const drive = list.find(
    (c) =>
      c.status === "active" &&
      (c.capabilities || []).some((cap) => cap.capability === "drive.files" && cap.enabled),
  );
  return drive?.id ?? null;
}

/** Files of this event still in tenant storage and not yet copied (nor failed in this job). */
async function pendingFiles(eventId: string, jobId: string | null, limit: number) {
  let q = supabaseAdmin
    .from(TABLES.STORED_FILES)
    .select("*")
    .eq("event_id", eventId)
    .eq("provider", "supabase")
    .is("extra->driveBackup", null)
    .order("uploaded_at", { ascending: true })
    .limit(limit);
  if (jobId)
    q = q.or(`extra->>driveBackupFailedJob.is.null,extra->>driveBackupFailedJob.neq.${jobId}`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapStoredFileRow(r as Parameters<typeof mapStoredFileRow>[0]));
}

async function countPendingFiles(eventId: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from(TABLES.STORED_FILES)
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("provider", "supabase")
    .is("extra->driveBackup", null);
  return count ?? 0;
}

async function countPending(eventId: string): Promise<number> {
  const [files, media] = await Promise.all([
    countPendingFiles(eventId),
    pendingMedia(eventId, null)
      .then((m) => m.length)
      .catch(() => 0),
  ]);
  return files + media;
}

// ---------------------------------------------------------------------------
// S9 · public images the event uses (media / sponsor-logos buckets)
// ---------------------------------------------------------------------------

async function eventImageRefs(eventId: string): Promise<PublicImageRef[]> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const [{ data: ev }, { data: speakers }, { data: orgs }, { data: tracks }] = await Promise.all([
    supabaseAdmin
      .from(TABLES.EVENTS)
      .select("banner_image, gallery_images")
      .eq("id", eventId)
      .maybeSingle(),
    supabaseAdmin.from(TABLES.EVENT_SPEAKERS).select("profile_image").eq("event_id", eventId),
    supabaseAdmin.from(TABLES.EVENT_ORGANIZATIONS).select("logo_url").eq("event_id", eventId),
    supabaseAdmin.from(TABLES.HACKATHON_TRACKS).select("image_url").eq("event_id", eventId),
  ]);
  const urls: Array<string | null | undefined> = [
    ev?.banner_image as string | null,
    ...(((ev?.gallery_images as string[] | null) ?? []) as string[]),
    ...(speakers ?? []).map((r) => r.profile_image as string | null),
    ...(orgs ?? []).map((r) => r.logo_url as string | null),
    ...(tracks ?? []).map((r) => r.image_url as string | null),
  ];
  return collectImageRefs(urls, base);
}

/** media_paths of this event's jobs; null when the column is missing (migration not applied). */
async function mediaJobs(eventId: string) {
  const { data, error } = await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .select("id, media_paths")
    .eq("event_id", eventId);
  if (error) return null;
  return (data ?? []) as Array<{ id: string; media_paths: string[] | null }>;
}

async function pendingMedia(eventId: string, jobId: string | null): Promise<PublicImageRef[]> {
  const jobs = await mediaJobs(eventId);
  if (!jobs) return [];
  const { done, failedThisJob } = mediaBackupState(jobs, jobId);
  const refs = await eventImageRefs(eventId);
  return refs.filter((r) => !done.has(r.key) && !failedThisJob.has(r.key));
}

async function appendMediaPaths(jobId: string, add: string[]): Promise<void> {
  if (!add.length) return;
  const { data } = await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .select("media_paths")
    .eq("id", jobId)
    .maybeSingle();
  await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .update({ media_paths: [...((data?.media_paths as string[] | null) ?? []), ...add] })
    .eq("id", jobId);
}

function imageMime(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return (
    {
      webp: "image/webp",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      svg: "image/svg+xml",
      gif: "image/gif",
    }[ext] || "application/octet-stream"
  );
}

export async function getLatestDriveBackup(eventId: string): Promise<DriveBackupJob | null> {
  const { data } = await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .select(JOB_COLS)
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as DriveBackupJob | null) ?? null;
}

/** Pending count for the UI ("12 files not yet in Drive"). */
export async function countFilesNotInDrive(eventId: string): Promise<number> {
  return countPending(eventId).catch(() => 0);
}

type Result = { ok: true; message: string } | { ok: false; error: string };

/**
 * Start (or continue) a backup for one event and copy a first batch right away,
 * so it works even when the cron is not scheduled. Callers verify ownership.
 */
export async function startDriveBackup(opts: {
  organizerId: string;
  eventId: string;
  actorId: string;
  batch?: number;
}): Promise<Result> {
  const connectionId = await activeDriveConnectionId(opts.organizerId);
  if (!connectionId) {
    return { ok: false, error: "Connect Google Drive in Connections first, then try again." };
  }

  let job = await getLatestDriveBackup(opts.eventId);
  if (!job || job.status === "done" || job.status === "failed") {
    const total = await countPending(opts.eventId);
    if (total === 0) return { ok: true, message: "Everything is already in your Drive." };
    const { data, error } = await supabaseAdmin
      .from(TABLES.DRIVE_BACKUPS)
      .insert({
        organizer_id: opts.organizerId,
        event_id: opts.eventId,
        status: "queued",
        files_total: total,
        requested_by: opts.actorId,
      })
      .select(JOB_COLS)
      .single();
    if (error || !data) {
      logger.error("[driveBackup] create job failed", { err: error?.message });
      return { ok: false, error: "Could not start the backup. Try again." };
    }
    job = data as DriveBackupJob;
  }

  const r = await runDriveBackupJob(job, connectionId, opts.batch ?? 25);
  return {
    ok: true,
    message:
      r.status === "done"
        ? `Backup finished: ${r.done} file${r.done === 1 ? "" : "s"} in your Drive${r.failed ? `, ${r.failed} failed` : ""}.`
        : `Copied ${r.done} of ${r.total} so far. Press "Continue backup" (or it continues automatically) to copy the rest.`,
  };
}

/** Copy up to `batch` files for one job; updates counters and finishes when nothing is left. */
async function runDriveBackupJob(
  job: DriveBackupJob,
  connectionId: string,
  batch: number,
): Promise<{ status: DriveBackupJob["status"]; done: number; failed: number; total: number }> {
  const now = () => new Date().toISOString();
  await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .update({ status: "running", updated_at: now() })
    .eq("id", job.id);

  let done = job.files_done;
  let failed = job.files_failed;
  let lastError: string | null = job.last_error;
  let rows: StoredFileRow[] = [];
  try {
    rows = await pendingFiles(job.event_id, job.id, batch);
  } catch (err) {
    lastError = err instanceof Error ? err.message : "list failed";
  }

  for (const row of rows) {
    try {
      const bytes = await supabaseDownload(row.providerFileId);
      const uploaded = await drivePut({
        connectionId,
        organizerId: job.organizer_id,
        eventId: job.event_id,
        folderKind: folderKindForCategory(row.category),
        submissionPath: row.extra?.submissionPath as
          { competition?: string; team?: string } | undefined,
        name: row.name,
        mime: row.mime,
        bytes,
        actorId: job.organizer_id,
        linkLibrary: false,
      });
      await updateStoredFile(row.id, {
        extra: {
          ...row.extra,
          driveBackup: { fileId: uploaded.providerFileId, webUrl: uploaded.webUrl, at: now() },
        },
      });
      done += 1;
    } catch (err) {
      failed += 1;
      lastError = err instanceof Error ? err.message : "copy failed";
      await updateStoredFile(row.id, {
        extra: { ...row.extra, driveBackupFailedJob: job.id },
      }).catch(() => undefined);
      logger.warn("[driveBackup] file failed", { fileId: row.id, err: lastError });
    }
  }

  // S9: then the event's public images, with whatever is left of this batch.
  let mediaLeft = 0;
  if (rows.length < batch) {
    const media = await pendingMedia(job.event_id, job.id).catch(() => [] as PublicImageRef[]);
    const slice = media.slice(0, batch - rows.length);
    const recorded: string[] = [];
    for (const ref of slice) {
      try {
        const { data: blob, error } = await supabaseAdmin.storage
          .from(ref.bucket)
          .download(ref.path);
        if (error || !blob) throw new Error(error?.message || "download failed");
        await drivePut({
          connectionId,
          organizerId: job.organizer_id,
          eventId: job.event_id,
          folderKind: "media",
          name: ref.name,
          mime: blob.type || imageMime(ref.name),
          bytes: Buffer.from(await blob.arrayBuffer()),
          actorId: job.organizer_id,
          linkLibrary: false,
        });
        recorded.push(ref.key);
        done += 1;
      } catch (err) {
        failed += 1;
        lastError = err instanceof Error ? err.message : "image copy failed";
        recorded.push(`!${job.id}:${ref.key}`);
        logger.warn("[driveBackup] image failed", { key: ref.key, err: lastError });
      }
    }
    await appendMediaPaths(job.id, recorded).catch(() => undefined);
    mediaLeft = media.length - slice.length;
  } else {
    mediaLeft = 1; // files still pending; images come after
  }

  const remaining = await pendingFiles(job.event_id, job.id, 1).catch(() => []);
  const finished = remaining.length === 0 && mediaLeft === 0;
  const status: DriveBackupJob["status"] = finished
    ? done === 0 && failed > 0
      ? "failed"
      : "done"
    : "running";
  const total = Math.max(job.files_total, done + failed);
  await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .update({
      status,
      files_done: done,
      files_failed: failed,
      files_total: total,
      last_error: lastError,
      updated_at: now(),
      finished_at: finished ? now() : null,
    })
    .eq("id", job.id);
  return { status, done, failed, total };
}

/** Cron worker: advance queued/running jobs. */
export async function processDriveBackups(maxJobs = 3, batch = 25) {
  const { data } = await supabaseAdmin
    .from(TABLES.DRIVE_BACKUPS)
    .select(JOB_COLS)
    .in("status", ["queued", "running"])
    .order("created_at", { ascending: true })
    .limit(maxJobs);
  let processed = 0;
  for (const job of (data ?? []) as DriveBackupJob[]) {
    const connectionId = await activeDriveConnectionId(job.organizer_id);
    if (!connectionId) {
      await supabaseAdmin
        .from(TABLES.DRIVE_BACKUPS)
        .update({
          status: "failed",
          last_error: "Google Drive is no longer connected.",
          finished_at: new Date().toISOString(),
        })
        .eq("id", job.id);
      continue;
    }
    await runDriveBackupJob(job, connectionId, batch);
    processed += 1;
  }
  return { processed };
}
