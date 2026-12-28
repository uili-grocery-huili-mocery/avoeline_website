-- F1 (doc 30 §7): repeated payment-proof warning. Additive only.
-- Each registration keeps the checksum of its proof file and an optional transaction ID,
-- so the organizer's review list can find the same proof or the same transaction used on
-- another registration of the SAME organizer. Nothing is ever rejected automatically.

alter table public.registrations
  add column if not exists proof_checksum text,
  add column if not exists transaction_ref text;

comment on column public.registrations.proof_checksum is
  'sha256 of the payment proof file (copied from stored_files by trigger); F1 duplicate warning.';
comment on column public.registrations.transaction_ref is
  'Optional bank transaction ID typed by the attendee, trimmed and upper-cased; F1 duplicate warning.';

create index if not exists registrations_org_proof_checksum_idx
  on public.registrations (organizer_id, proof_checksum)
  where proof_checksum is not null;
create index if not exists registrations_org_transaction_ref_idx
  on public.registrations (organizer_id, transaction_ref)
  where transaction_ref is not null;

-- Keep proof_checksum in step with payment_proof_path ("file:{uuid}" refs), whichever
-- code path sets the proof, and normalize transaction_ref.
create or replace function public.registrations_proof_fingerprint()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ref text := nullif(trim(coalesce(new.payment_proof_path, '')), '');
  file_id uuid;
begin
  if tg_op = 'INSERT' or new.payment_proof_path is distinct from old.payment_proof_path then
    new.proof_checksum := null;
    if ref is not null and ref like 'file:%' then
      begin
        file_id := substring(ref from 6)::uuid;
      exception when others then
        file_id := null;
      end;
      if file_id is not null then
        select nullif(sf.checksum, '') into new.proof_checksum
          from public.stored_files sf
         where sf.id = file_id and sf.category = 'payment_proof';
      end if;
    end if;
  end if;
  if new.transaction_ref is not null then
    new.transaction_ref := nullif(upper(regexp_replace(trim(new.transaction_ref), '\s+', '', 'g')), '');
  end if;
  return new;
end;
$$;

revoke all on function public.registrations_proof_fingerprint() from public, anon, authenticated;

drop trigger if exists registrations_proof_fingerprint on public.registrations;
create trigger registrations_proof_fingerprint
  before insert or update of payment_proof_path, transaction_ref on public.registrations
  for each row execute function public.registrations_proof_fingerprint();

-- Backfill existing proofs.
update public.registrations r
   set proof_checksum = nullif(sf.checksum, '')
  from public.stored_files sf
 where r.proof_checksum is null
   and r.payment_proof_path like 'file:%'
   and sf.category = 'payment_proof'
   and sf.id::text = substring(r.payment_proof_path from 6);
