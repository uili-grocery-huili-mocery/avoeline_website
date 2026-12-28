-- F2 (doc 30 §7): payment code and seat timer. Additive only.
-- An organizer can hold unpaid seats for 1, 6, 24, 48 or 72 hours (events.extra
-- ->> 'paymentHoldHours'; off by default). A registration that owes money and has no
-- proof gets payment_due_at. When the time passes with no proof, the cron job
-- (/api/cron/payment-holds) cancels it with reason payment_timeout, the seat opens and
-- the waitlist moves. Uploading a proof stops the timer (trigger below).

alter table public.registrations
  add column if not exists payment_due_at timestamptz;

comment on column public.registrations.payment_due_at is
  'F2: unpaid seat is released after this time if no payment proof was sent; null = no timer.';

-- The cron job's scan: only rows that still have a timer. ("Awaiting payment" is stored
-- as pending_approval by the app's status map, so the index does not filter on status.)
create index if not exists registrations_payment_due_idx
  on public.registrations (payment_due_at)
  where payment_due_at is not null;

-- A proof stops the timer, whichever code path saves it.
create or replace function public.registrations_payment_hold_stop()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if nullif(trim(coalesce(new.payment_proof_path, '')), '') is not null then
    new.payment_due_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.registrations_payment_hold_stop() from public, anon, authenticated;

drop trigger if exists registrations_payment_hold_stop on public.registrations;
create trigger registrations_payment_hold_stop
  before insert or update of payment_proof_path, payment_due_at on public.registrations
  for each row execute function public.registrations_payment_hold_stop();
