-- 2026-12-14 — Client roles can read only the public display columns of public.events.
--
-- Found while designing the mobile API: the `events_read` policy lets anon and
-- authenticated read EVERY column of published public events through the REST API,
-- using the anon key that ships in the website bundle. That included access_code (the
-- private/hackathon entry gate), meeting_password, meeting_link, payment_instructions,
-- pricing internals, extra (access settings), revenue and budget_total.
--
-- Nothing in the app reads events with a client role: website pages and /api/v1 read
-- with the service role and return allowlisted DTOs. Client roles still need some
-- columns, because other tables' RLS policies (ticket_tiers, agenda, speakers,
-- registrations) look events up as the calling role — those use
-- id, organizer_id, org_id, status, visibility, deleted_at.
--
-- Fix: drop the table-wide SELECT and grant SELECT on an explicit allowlist of
-- non-sensitive columns. Rows are still limited by the existing `events_read` policy.
-- New columns are hidden from clients by default from now on. No data is touched.
-- Rollback: `grant select on table public.events to anon, authenticated;`

revoke select on table public.events from anon, authenticated;

grant select (
  -- used by other tables' RLS policies
  id, organizer_id, org_id, status, visibility, deleted_at,
  -- public display fields (same information as the public event page)
  title, short_description, description, super_category_id, event_format_id,
  event_type, category, format, language,
  banner_image, gallery_images, promo_video_url,
  venue_name, address, city, country, maps_url,
  start_date, start_time, end_date, end_time, timezone, is_recurring,
  total_seats, available_seats, waitlist_enabled,
  is_free, currency, requires_approval, requires_registration,
  registration_open_date, registration_close_date,
  issue_certificates, hackathon_enabled,
  allow_group_registration, group_min_size, group_max_size,
  website_featured, is_test, is_demo, moderation_unpublished,
  published_at, created_at, updated_at
) on public.events to anon, authenticated;
