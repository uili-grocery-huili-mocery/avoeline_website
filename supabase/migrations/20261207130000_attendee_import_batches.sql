-- S6 · Attendee import batches (plans/2026-12-06-modular-multi-tenant-platform.md §12.1).
--
-- Additive. One row per import so "Undo import" can reverse everything it did:
-- cancel the registrations it created, delete the hackathon teams it created,
-- and put updated registrations back the way they were. Large files commit in
-- chunks of ≤500 rows that all append to the same batch.
-- Server-only (service role): RLS on, no policies.

create table if not exists public.attendee_import_batches (
  id uuid primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  organizer_id uuid,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Registrations this import created.
  registration_ids uuid[] not null default '{}',
  -- Hackathon teams this import created.
  team_ids uuid[] not null default '{}',
  -- Re-imported (updated) registrations: [{ "id", "before": {…columns}, "afterUpdatedAt" }].
  updates jsonb not null default '[]'::jsonb,
  undone_at timestamptz,
  undo_summary jsonb
);

create index if not exists attendee_import_batches_event_idx
  on public.attendee_import_batches (event_id, created_at desc);

alter table public.attendee_import_batches enable row level security;
