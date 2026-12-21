-- Registration open/close dates saved before 2026-12-21 were date-only values written
-- as midnight UTC (new Date("2027-02-10")). In Asia/Karachi that closed registration
-- at 5 AM on the close day. Re-anchor them in the event's own timezone:
--   open  -> 00:00:00 local on that day
--   close -> 23:59:59 local on that day
-- Only rows still at exactly 00:00:00 UTC and last saved before the fix shipped are
-- touched, so dates saved by the new code are left alone. Re-running is a no-op.
--
-- Preview (run first if you want to see the rows):
--   select id, title, timezone, registration_open_date, registration_close_date
--   from public.events
--   where updated_at < '2026-12-21 15:30:00+00'
--     and ((registration_close_date at time zone 'UTC')::time = '00:00:00'
--       or (registration_open_date at time zone 'UTC')::time = '00:00:00');

with tz as (
  select
    e.id,
    case
      when e.timezone is not null
        and exists (select 1 from pg_timezone_names n where n.name = e.timezone)
        and (e.timezone like '%/%' or e.timezone = 'UTC')
        then e.timezone
      when e.timezone ~* '(pakistan|\mpkt\M|karachi)' then 'Asia/Karachi'
      when e.timezone ~* 'pacific' then 'America/Los_Angeles'
      when e.timezone ~* 'eastern' then 'America/New_York'
      when e.timezone ~* 'central european' then 'Europe/Berlin'
      when e.timezone ~* 'utc\s*[+-]\s*\d{1,2}' then
        'Etc/GMT' ||
        case when substring(e.timezone from '(?i)utc\s*([+-])') = '+' then '-' else '+' end ||
        (substring(e.timezone from '(?i)utc\s*[+-]\s*(\d{1,2})'))::int::text
      else 'UTC'
    end as zone
  from public.events e
  where e.updated_at < '2026-12-21 15:30:00+00'
)
update public.events e
set
  registration_open_date = case
    when e.registration_open_date is not null
      and (e.registration_open_date at time zone 'UTC')::time = '00:00:00'
      then ((e.registration_open_date at time zone 'UTC')::date)::timestamp at time zone tz.zone
    else e.registration_open_date
  end,
  registration_close_date = case
    when e.registration_close_date is not null
      and (e.registration_close_date at time zone 'UTC')::time = '00:00:00'
      then ((e.registration_close_date at time zone 'UTC')::date + time '23:59:59') at time zone tz.zone
    else e.registration_close_date
  end
from tz
where tz.id = e.id
  and (
    (e.registration_open_date is not null
      and (e.registration_open_date at time zone 'UTC')::time = '00:00:00')
    or (e.registration_close_date is not null
      and (e.registration_close_date at time zone 'UTC')::time = '00:00:00')
  );
