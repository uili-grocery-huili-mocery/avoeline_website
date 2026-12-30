-- Public event page views (doc 30 F5 sponsor report, organizer analytics). Additive only.
-- One atomic increment of events.views; the app decides what counts (no bots, no
-- prefetches, no organizer previews, once per visitor per 30 minutes) and stores nothing
-- about the visitor. Only published events count. Service role only.

create or replace function public.increment_event_views(p_event_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.events
     set views = coalesce(views, 0) + 1
   where id = p_event_id
     and status = 'published';
$$;

revoke all on function public.increment_event_views(uuid) from public, anon, authenticated;
grant execute on function public.increment_event_views(uuid) to service_role;
