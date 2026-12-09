-- Phase E (docs/architecture/modules.md): modules that are not built yet are "coming soon".
-- The code list COMING_SOON_MODULE_KEYS (src/features/permissions/moduleKeys.ts) is what
-- the app enforces; this keeps the admin Modules screen's flag in step with it.
-- Data-only and reversible (set coming_soon = false when a module ships). No schema change.

update public.modules
set coming_soon = true
where key in (
  'ushers_ops',
  'ai_designer',
  'sponsors_invoicing_templates',
  'website_builder',
  'api_access',
  'vendor_event_marketing',
  'vendor_analytics'
)
  and coming_soon = false;

-- Marketing claims must match what is shipped (CLAUDE.md rule 11). Only touches the
-- seeded wording; an admin-edited description is left alone.
update public.subscription_plans
set description = 'Portfolio highlights. Vendor analytics coming soon.'
where key = 'vendor_pro'
  and description = 'Portfolio highlights and analytics.';
