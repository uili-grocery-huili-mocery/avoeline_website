-- S5 · Vendor storage quota (plans/2026-12-06-modular-multi-tenant-platform.md §12.1).
--
-- Additive. Vendors upload logos, covers, portfolio and service images to the public
-- `media` bucket, but usage was only ever counted on organizer_profiles, so vendor
-- uploads were never metered and were checked against the organizer Free limit.
-- plan_limits already holds vendor_free / vendor_pro storage_mb (P3).

-- 1. Vendor usage counter.
alter table public.vendor_profiles
  add column if not exists storage_bytes_used bigint not null default 0;

-- 2. Backfill from what vendors already stored. Non-event media paths are
--    `{folder}/{owner_id}/{file}` (src/features/files/uploadKinds.ts pathForUploadKind).
update public.vendor_profiles vp
set storage_bytes_used = coalesce((
  select sum(coalesce((o.metadata ->> 'size')::bigint, 0))
  from storage.objects o
  where o.bucket_id = 'media'
    and o.name like '%/' || vp.user_id::text || '/%'
), 0)
where vp.storage_bytes_used = 0;

-- 3. One atomic counter for both tenant kinds: organizers first (unchanged
--    behaviour), otherwise the vendor row. Same signature and grants as P6.
create or replace function public.add_storage_usage(p_user uuid, p_delta bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used bigint;
begin
  update public.organizer_profiles
  set storage_bytes_used = greatest(0, storage_bytes_used + p_delta)
  where user_id = p_user
  returning storage_bytes_used into v_used;
  if found then
    return v_used;
  end if;

  update public.vendor_profiles
  set storage_bytes_used = greatest(0, storage_bytes_used + p_delta)
  where user_id = p_user
  returning storage_bytes_used into v_used;
  return v_used;
end;
$$;

revoke all on function public.add_storage_usage(uuid, bigint) from public, anon, authenticated;
grant execute on function public.add_storage_usage(uuid, bigint) to service_role;
