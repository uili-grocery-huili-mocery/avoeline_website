-- P10 · Certificate verification that survives deletion (plan §10.3).
-- Additive: new table + backfill from existing certificates. No FK to certificates/events,
-- so deleting an event (admin_purge_event) or its files never removes the proof.

create table if not exists public.certificate_verifications (
  -- The long verification code printed in links/QR (certificates.verification_code).
  code text primary key,
  -- Human code AVO-XXXXXX printed on the certificate (rule 10). Filled at issue / lazily.
  short_code text unique,
  certificate_id uuid,
  organizer_id uuid,
  event_id uuid,
  recipient_name text not null default '',
  event_title text not null default '',
  role text,
  issuer_name text,
  issued_at timestamptz not null default now(),
  status text not null default 'issued',
  revoked_at timestamptz,
  -- SHA-256 of the template layout used at issue time.
  template_snapshot_hash text,
  -- SHA-256 of the canonical JSON of the fields above (code, names, title, role, issuer, issued_at).
  payload_hash text,
  -- HMAC-SHA256(payload_hash) with CERTIFICATE_SIGNING_SECRET; null when not configured.
  signature text,
  -- Template JSON without images + certificate data (a few KB) so a plain copy can still be
  -- downloaded after the event is gone.
  render_payload jsonb,
  created_at timestamptz not null default now(),
  constraint certificate_verifications_status_check check (status in ('issued', 'revoked'))
);

create index if not exists certificate_verifications_certificate_id_idx
  on public.certificate_verifications (certificate_id);
create index if not exists certificate_verifications_event_id_idx
  on public.certificate_verifications (event_id);

alter table public.certificate_verifications enable row level security;
revoke all on table public.certificate_verifications from anon, authenticated;
grant all on table public.certificate_verifications to service_role;

-- Immutable proof: the recorded facts never change. Only status/revoked_at may change, and
-- issuer/hashes/signature/short code/render payload may be filled once when still empty
-- (rows backfilled below are signed lazily by the app).
create or replace function public.certificate_verifications_guard()
returns trigger
language plpgsql
as $$
begin
  if new.code is distinct from old.code
     or new.recipient_name is distinct from old.recipient_name
     or new.event_title is distinct from old.event_title
     or new.role is distinct from old.role
     or (old.issuer_name is not null and new.issuer_name is distinct from old.issuer_name)
     or new.issued_at is distinct from old.issued_at
     or new.certificate_id is distinct from old.certificate_id
     or (old.payload_hash is not null and new.payload_hash is distinct from old.payload_hash)
     or (old.signature is not null and new.signature is distinct from old.signature)
     or (old.short_code is not null and new.short_code is distinct from old.short_code)
     or (old.template_snapshot_hash is not null
         and new.template_snapshot_hash is distinct from old.template_snapshot_hash)
     or (old.render_payload is not null and new.render_payload is distinct from old.render_payload)
  then
    raise exception 'certificate_verifications rows are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists certificate_verifications_guard on public.certificate_verifications;
create trigger certificate_verifications_guard
  before update on public.certificate_verifications
  for each row execute function public.certificate_verifications_guard();

-- Backfill existing certificates (unsigned; the app signs them on first view).
insert into public.certificate_verifications (
  code, certificate_id, organizer_id, event_id, recipient_name, event_title, role,
  issuer_name, issued_at, status
)
select
  c.verification_code,
  c.id,
  c.organizer_id,
  c.event_id,
  coalesce(c.data->>'recipient_name', ''),
  coalesce(c.data->>'event_title', ''),
  nullif(c.data->>'role', ''),
  nullif(c.data->>'issuer_name', ''),
  coalesce(c.issued_at, c.created_at, now()),
  case when c.status = 'revoked' then 'revoked' else 'issued' end
from public.certificates c
where c.verification_code is not null and c.verification_code <> ''
on conflict (code) do nothing;
