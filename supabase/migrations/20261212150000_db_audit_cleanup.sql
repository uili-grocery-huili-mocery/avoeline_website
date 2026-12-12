-- Database audit (2026-12-12): remove what the app does not use, close storage listing.
--
-- Every object dropped here was checked first, in production and locally:
--   * no reference in src/, scripts/ or data/ (TABLES constants removed in the same change);
--   * no database function, view, trigger or foreign key depends on it;
--   * it is empty (0 rows) — or, for the materialized view, holds only derived counts.
-- Kept on purpose: discount_offers / discount_redemptions / registrations.offer_* (3 rows,
-- still used by cleanup_is_test_data()), module_catalog (still read), and indexes the
-- advisor lists as "unused" (the platform has little traffic yet; they back real queries).

-- 1. Tables for removed or replaced features (CLAUDE.md rule 9: mentors, announcements,
--    judging rubric; organizer SMTP is not allowed — rule 1). All empty.
drop table if exists public.hackathon_mentors;
drop table if exists public.hackathon_announcements;
drop table if exists public.hackathon_scores;
drop table if exists public.hackathon_submissions;
drop table if exists public.organizer_email_connections;

-- 2. Materialized view nothing reads or refreshes (counts are computed live with the
--    1,000-row-safe readers). Derived data only.
drop materialized view if exists public.mv_event_registration_counts;

-- 3. Production-only columns from an abandoned branch; empty in every row, never read.
alter table public.events drop column if exists access_code_hash;
alter table public.event_invites drop column if exists verified_at;

-- 4. Storage: public buckets serve files by URL without any policy. These SELECT
--    policies only added the ability for anyone to LIST every object (file names include
--    tenant ids). Server code lists with the service role.
drop policy if exists media_public_read on storage.objects;
drop policy if exists sponsor_logos_public_read on storage.objects;

-- 5. Storage limits: the fallback bucket had no size cap; sponsor logos are images only
--    (the upload kinds for this bucket already accept images and SVG only).
update storage.buckets set file_size_limit = 52428800
 where id = 'file-fallback' and file_size_limit is null;
update storage.buckets set allowed_mime_types = array['image/*']
 where id = 'sponsor-logos' and allowed_mime_types is null;
