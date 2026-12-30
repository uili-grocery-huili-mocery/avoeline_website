-- events.is_free (and pricing.isFree) are now derived, never typed in. Additive only.
--
-- The flag could disagree with the prices: "Free" on the basics form left priced ticket
-- types in ticket_tiers (so registration charged their price while every "is this paid?"
-- check said free and no payment was asked for), and a priced ticket type added later on
-- the Tickets tab left the flag at free. Now the database decides, with the same rule
-- registration uses to charge:
--   * the event has ticket types (ticket_tiers): paid when any active one costs more than 0;
--   * otherwise: paid when pricing.basePrice or any pricing.tiers price is more than 0.

create or replace function public.event_charges(p_event_id uuid, p_pricing jsonb)
returns boolean
language sql
stable
set search_path = public
as $$
  select case
    when exists (select 1 from public.ticket_tiers where event_id = p_event_id) then
      exists (
        select 1 from public.ticket_tiers
         where event_id = p_event_id
           and coalesce(active, true)
           and coalesce(price, 0) > 0
      )
    else
      (case when coalesce(p_pricing->>'basePrice', '') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$'
            then (p_pricing->>'basePrice')::numeric else 0 end) > 0
      or exists (
        select 1
          from jsonb_array_elements(
                 case when jsonb_typeof(p_pricing->'tiers') = 'array'
                      then p_pricing->'tiers' else '[]'::jsonb end) t
         where coalesce(t->>'price', '') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$'
           and (t->>'price')::numeric > 0
      )
  end;
$$;

revoke all on function public.event_charges(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.event_charges(uuid, jsonb) to service_role;

-- On every insert, and every update of pricing / is_free, set both copies of the flag.
create or replace function public.events_derive_is_free()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.is_free := not public.event_charges(new.id, new.pricing);
  new.pricing := coalesce(new.pricing, '{}'::jsonb) || jsonb_build_object('isFree', new.is_free);
  return new;
end;
$$;

drop trigger if exists events_derive_is_free on public.events;
create trigger events_derive_is_free
  before insert or update of pricing, is_free on public.events
  for each row execute function public.events_derive_is_free();

-- A ticket type added, changed or removed: recompute that event's flag.
create or replace function public.ticket_tiers_refresh_event_free()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    update public.events set pricing = pricing where id = new.event_id;
  end if;
  if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.event_id is distinct from new.event_id) then
    update public.events set pricing = pricing where id = old.event_id;
  end if;
  return null;
end;
$$;

revoke all on function public.ticket_tiers_refresh_event_free() from public, anon, authenticated;

drop trigger if exists ticket_tiers_refresh_event_free on public.ticket_tiers;
create trigger ticket_tiers_refresh_event_free
  after insert or update of price, active, event_id or delete on public.ticket_tiers
  for each row execute function public.ticket_tiers_refresh_event_free();

-- Bring every existing event in line once.
update public.events set pricing = pricing where id is not null;
