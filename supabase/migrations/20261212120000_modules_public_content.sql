-- Public website content for each module (Cobalt redesign V2).
--
-- The `modules` registry is the single source of what the platform sells; the public
-- Features and Plans pages now read it (the older `module_catalog` copy only repeated
-- labels). These columns hold the public copy the SaaS owner edits in Admin › Modules:
--   category      group on the Features page
--   tagline       one line under the module name
--   highlights    short bullet list of what ships (CLAUDE.md rule 11: shipped only;
--                 coming-soon modules say so via `coming_soon`)
--   show_on_site  hide a module from the public pages without deactivating it
-- Additive and idempotent; seeds only rows whose copy is still empty, so owner edits stay.

alter table public.modules add column if not exists category text;
alter table public.modules add column if not exists tagline text;
alter table public.modules add column if not exists highlights text[] not null default '{}';
alter table public.modules add column if not exists show_on_site boolean not null default true;

with seed(key, category, tagline, highlights) as (
  values
  ('events_dashboard', 'Run the event', 'Publish an event and see where it stands at a glance.',
    array['Draft, publish and share a public event page',
          'Getting-started checklist and next-step hints',
          'Live counts for registrations, seats and check-ins']),
  ('registrations', 'Run the event', 'Registration forms, tickets and payment review in one flow.',
    array['Custom registration forms with required questions',
          'Ticket tiers, promo codes and seat limits enforced by the server',
          'Payment-proof upload and approval before a seat is confirmed',
          'QR tickets and AVO short codes, CSV import of attendees']),
  ('access_control', 'Run the event', 'Decide exactly who can see and register for an event.',
    array['Public, private, invite-only and hybrid events',
          'Guest lists, invite links and access codes',
          'Rate-limited code checks on the public page']),
  ('ushers_ops', 'Run the event', 'Multi-device check-in with checkpoints and on-ground staff.',
    array['Check-in desk for staff with only check-in access',
          'Mobile scanner app check-in (exactly once, double-scan safe)']),
  ('teams_basic', 'People and teams', 'Staff teams for everyone helping run your events.',
    array['Staff teams with leads and join codes',
          'Assign teams to events']),
  ('teams_advanced_roles', 'People and teams', 'Fine-grained roles for staff and collaborators.',
    array['Custom positions with exact page permissions',
          'Event or organizer-wide access grants with expiry',
          'Recruitment forms for volunteers and staff']),
  ('hackathon_ops', 'Competitions', 'Run hackathons and competitions end to end.',
    array['Competitions with phases and timed tasks',
          'Team submissions and review',
          'Per-competition live scoreboard',
          'Judges by private invite link; CTF flags stored hashed']),
  ('certificates', 'Credentials', 'Certificates anyone can verify.',
    array['Certificate designer with templates',
          'Bulk issue and email to attendees',
          'Public verification by code; PDFs rendered on demand']),
  ('sponsors_basic', 'Partners and vendors', 'Sponsors and partners with tiers and public display.',
    array['Sponsor tiers and logos on the event page',
          'Sponsor and partner directory per event']),
  ('sponsors_invoicing_templates', 'Partners and vendors', 'Invoices and templates for sponsors.',
    array[]::text[]),
  ('vendor_store', 'Partners and vendors', 'Find, quote and book vendors for your events.',
    array['Vendor marketplace by category',
          'Quote requests, itemized offers and counter-offers',
          'Bookings and reviews after the event']),
  ('analytics_basic', 'Insights and AI', 'See how registrations and check-ins are going.',
    array['Registrations over time and per event',
          'Check-in rate and revenue actually paid',
          'Attendee feedback summaries']),
  ('ai_planner', 'Insights and AI', 'Plan your event with an AI assistant.',
    array['AI-assisted planning chat for your events']),
  ('ai_designer', 'Insights and AI', 'AI-generated event designs.', array[]::text[]),
  ('website_builder', 'Platform', 'A custom website for your event.', array[]::text[]),
  ('api_access', 'Platform', 'Programmatic access to your events.', array[]::text[]),
  ('vendor_dashboard', 'For vendors', 'Your vendor home: requests, bookings and profile.',
    array['Recent quote requests and upcoming bookings',
          'Profile strength and track record']),
  ('vendor_quotes', 'For vendors', 'Answer quote requests with itemized offers.',
    array['Itemized quotes with tax, discount and terms',
          'Reusable quotation templates',
          'Counter-offers until both sides agree']),
  ('vendor_services', 'For vendors', 'List the services organizers can request.',
    array['Service catalog with packages and pricing']),
  ('vendor_bookings', 'For vendors', 'Every confirmed booking in one place.',
    array['Booking details and status per event']),
  ('vendor_portfolio', 'For vendors', 'Show your best work to organizers.',
    array['Portfolio images and videos on your public profile']),
  ('vendor_event_marketing', 'For vendors', 'Promote the events you serve.', array[]::text[]),
  ('vendor_analytics', 'For vendors', 'Vendor performance analytics.', array[]::text[])
)
update public.modules m
set category = coalesce(m.category, s.category),
    tagline = coalesce(m.tagline, s.tagline),
    highlights = case when cardinality(m.highlights) = 0 then s.highlights else m.highlights end
from seed s
where m.key = s.key;
