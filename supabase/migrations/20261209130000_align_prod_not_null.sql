-- QA 2026-12-09 (fresh-DB replay vs production column snapshot): production has these
-- columns NOT NULL, the migration history left them nullable. In production this is a
-- no-op; on a fresh database it brings the constraint in line. Guarded so it never fails
-- on data that already has nulls (it then leaves the column as is and says so).
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'plan_changes'
                and column_name = 'organizer_id' and is_nullable = 'YES') then
    if exists (select 1 from public.plan_changes where organizer_id is null) then
      raise notice 'plan_changes.organizer_id has nulls; NOT NULL not applied';
    else
      alter table public.plan_changes alter column organizer_id set not null;
    end if;
  end if;

  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'reviews'
                and column_name = 'reviewer_id' and is_nullable = 'YES') then
    if exists (select 1 from public.reviews where reviewer_id is null) then
      raise notice 'reviews.reviewer_id has nulls; NOT NULL not applied';
    else
      alter table public.reviews alter column reviewer_id set not null;
    end if;
  end if;
end $$;
