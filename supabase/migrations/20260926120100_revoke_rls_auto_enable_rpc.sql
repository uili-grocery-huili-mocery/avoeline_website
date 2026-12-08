-- public.rls_auto_enable() is created by Supabase on newer cloud projects; a fresh local
-- stack may not have it. Revoke only when it exists (QA 2026-12-09: fresh-DB replay).
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public;
    revoke all on function public.rls_auto_enable() from anon;
    revoke all on function public.rls_auto_enable() from authenticated;
  end if;
end $$;
