-- Hackathon columns the code already writes (2026-12-09 QA, select/insert audit).
--
-- saveHackathonTask writes hackathon_tasks.extra (organizer brief + attachment) and the
-- task-submission insert writes hackathon_task_submissions.organizer_notes. Neither column
-- exists in the migrations or in the production snapshot, so PostgREST rejects the whole
-- write: organizers cannot save tasks ("Could not save the task.") and participants
-- cannot submit task answers; the Submissions tab query fails and shows nothing.
-- Judge invite / re-invite / scoring write hackathon_judges.updated_at, which also does
-- not exist: inviting a judge throws, and the other judge updates silently do nothing.
-- Additive and idempotent.

alter table public.hackathon_tasks
  add column if not exists extra jsonb not null default '{}'::jsonb;

alter table public.hackathon_task_submissions
  add column if not exists organizer_notes text;

alter table public.hackathon_judges
  add column if not exists updated_at timestamptz not null default now();
