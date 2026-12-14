-- 2026-12-15 — Event access codes at rest: keyed hash + encrypted copy (ENGINEERING_RULES S7).
--
-- events.access_code held the private-event / hybrid-tier entry code in plain text.
-- From now on the app writes:
--   access_code_hash  HMAC-SHA256 of the trimmed code (key derived from the server
--                     encryption secret) — used to check a submitted code, constant-time;
--   access_code_enc   AES-256-GCM ciphertext — only so the organizer can still view and
--                     share the code on the Access page;
--   access_code       NULL (legacy plain column; still read as a fallback for rows saved
--                     before this change, cleared the next time the code is saved).
-- The HMAC key and the encryption key live only on the server, so a database copy alone
-- reveals no codes. Neither new column is readable by client roles (events uses a
-- column allowlist since 20261214120000). Additive; no data is changed here.

alter table public.events add column if not exists access_code_hash text;
alter table public.events add column if not exists access_code_enc text;

comment on column public.events.access_code_hash is
  'HMAC-SHA256 (server key) of the trimmed event access code; compare in constant time.';
comment on column public.events.access_code_enc is
  'AES-256-GCM ciphertext of the event access code (iv:tag:data), for the organizer view only.';
comment on column public.events.access_code is
  'Legacy plain access code. Cleared on save; read only as a fallback. Do not write.';
