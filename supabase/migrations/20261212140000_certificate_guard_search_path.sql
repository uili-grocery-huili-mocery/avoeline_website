-- Supabase security advisor (2026-12-12): certificate_verifications_guard had a role-mutable
-- search_path. Pin it like every other function. Behaviour unchanged; idempotent.
alter function public.certificate_verifications_guard() set search_path = public;
