-- Vendor plan end date (same rule as organizer plans): approving a Vendor Pro payment
-- sets it; after it the vendor gets Vendor Free's limits, and after 30 more days the
-- daily job moves the account to Vendor Free. Additive only.

alter table public.vendor_profiles
  add column if not exists plan_expires_at timestamptz;

create index if not exists vendor_profiles_plan_expires_idx
  on public.vendor_profiles (plan_expires_at)
  where plan_expires_at is not null;

create index if not exists organizer_profiles_plan_expires_idx
  on public.organizer_profiles (plan_expires_at)
  where plan_expires_at is not null;

-- plan_changes logs vendor changes with vendor_id and no organizer_id, but organizer_id
-- was NOT NULL, so every vendor row was refused (the app did not check the error).
-- Relax it and require one of the two instead.
alter table public.plan_changes
  alter column organizer_id drop not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plan_changes_tenant_check') then
    alter table public.plan_changes
      add constraint plan_changes_tenant_check
      check (organizer_id is not null or vendor_id is not null);
  end if;
end $$;
