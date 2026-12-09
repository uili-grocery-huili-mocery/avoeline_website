-- S9 · "Back up to my Drive" also copies the event's public images
-- (banner, gallery, speaker photos, sponsor/partner logos, competition images).
--
-- Additive. Those images are public media-bucket objects, not stored_files rows,
-- so the job records them here: "bucket/path" = copied, "!<job id>:bucket/path" =
-- failed in that job (a later job retries it).

alter table public.drive_backups
  add column if not exists media_paths text[] not null default '{}';
