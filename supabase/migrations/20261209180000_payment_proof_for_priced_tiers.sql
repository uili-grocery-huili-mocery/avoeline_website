-- Payment-proof field for events whose ticket tiers carry a price (2026-12-09 QA, W1).
--
-- Registration charges the chosen tier's price, but the payment_screenshot form field was
-- synced only from the event's own free/paid flag. An event marked free with priced tiers
-- (added later on the Tickets tab) charged attendees with no way to upload proof.
-- The app now re-syncs on every tier change (syncPaymentField); this backfills existing
-- events once. Additive: inserts the field, or un-archives an archived one. Idempotent.

-- 1. Un-archive an existing payment field on events with an active priced tier.
update public.event_form_fields f
set archived_at = null,
    required = true,
    is_system = true,
    type = 'file',
    scope = 'per_group',
    updated_at = now()
where f.key = 'payment_screenshot'
  and f.archived_at is not null
  and exists (
    select 1 from public.ticket_tiers t
    where t.event_id = f.event_id and coalesce(t.active, true) and coalesce(t.price, 0) > 0
  );

-- 2. Insert it where it never existed.
insert into public.event_form_fields
  (event_id, key, label, type, required, options, order_index, scope, is_system, validation)
select t.event_id,
       'payment_screenshot',
       'Payment screenshot',
       'file',
       true,
       '[]'::jsonb,
       coalesce((select max(order_index) from public.event_form_fields x where x.event_id = t.event_id), 99) + 1,
       'per_group',
       true,
       '{"accept": ["image/*"], "maxBytes": 5242880}'::jsonb
from (
  select distinct event_id from public.ticket_tiers
  where coalesce(active, true) and coalesce(price, 0) > 0
) t
where not exists (
  select 1 from public.event_form_fields f
  where f.event_id = t.event_id and f.key = 'payment_screenshot'
);
