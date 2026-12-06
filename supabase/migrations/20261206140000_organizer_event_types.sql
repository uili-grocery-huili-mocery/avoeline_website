-- P5 · Event types an organizer runs (onboarding "Your events" step).
-- Additive: one nullable-safe array column; drives plan "best fit" and module hints.
alter table public.organizer_profiles
  add column if not exists event_types text[] not null default '{}';
