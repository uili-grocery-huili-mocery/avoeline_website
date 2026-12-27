-- Phase 0 "Tell the truth" (docs/30-plans-modules-and-features-change-file.md §8, §10).
-- Additive and update-only: one new column, corrected plan rows and limits, and CMS
-- copy that no longer claims what the product does not do. Nothing is deleted; untrue
-- CMS blocks are hidden (visible = false) so the owner can still see and edit them.
--
-- Owner decisions used (doc 30 §12 defaults): D1 Campus shows "From PKR 14,999";
-- D2 Free = 200 registrations per event; D3 "Prices exclude applicable taxes";
-- D4 campus@/enterprise@ not confirmed, so the Contact page uses info@aroxes.com.
--
-- Prices and limits in CMS text use live tokens ({{price:pro}}, {{limit:free:registrations}}),
-- filled from subscription_plans / plan_limits when the page renders.

-- ── 1. Plans ────────────────────────────────────────────────────────────────

alter table public.subscription_plans
  add column if not exists price_from boolean not null default false;

comment on column public.subscription_plans.price_from is
  'Show the price as a starting price ("From PKR x") on the public site.';

-- Free: 2 active events, 200 registrations per event, 3 staff seats (storage unchanged).
update public.plan_limits
   set max_active_events = 2,
       max_attendees_per_event = 200,
       staff_seats = 3,
       updated_at = now()
 where plan_key = 'free';

update public.subscription_plans
   set billing_note = 'No card needed. No ticket fee.',
       highlight_features = array[
         'Tickets, tiers, promo codes and payment proof review',
         'QR tickets and check-in',
         'Invites, access codes and guest lists',
         'Custom sign-up questions and a public event page',
         'Teams, sponsors and basic analytics',
         'AI Planner'
       ],
       updated_at = now()
 where key = 'free';

update public.subscription_plans
   set badge_text = 'Best for regular events',
       billing_note = 'Billed by bank transfer with an invoice.',
       highlight_features = array[
         'Everything in Free',
         'Verifiable certificates',
         'Hackathon and CTF tools',
         'Advanced team roles and recruitment forms',
         'Vendor marketplace'
       ],
       updated_at = now()
 where key = 'pro';

update public.subscription_plans
   set name = 'Campus & Enterprise',
       price_from = true,
       billing_note = 'Bank transfer or purchase order.',
       cta_label = 'Talk to us',
       cta_href = '/contact?topic=enterprise',
       highlight_features = array[
         'Everything in Pro',
         'Department and club hierarchy',
         'Help with setup and a named contact'
       ],
       updated_at = now()
 where key = 'enterprise';

-- ── 2. Plans FAQs (site_faqs, scope "plans") ───────────────────────────────

update public.site_faqs set
  question = 'What does Avoeline cost?',
  answer_md = 'Free is PKR 0. Pro is {{price:pro}} a month or {{price:pro:year}} a year. Campus & Enterprise starts at {{price:enterprise}} a month. Prices exclude applicable taxes.'
 where scope = 'plans' and question = 'What does it cost?';

update public.site_faqs set
  question = 'How do I pay?',
  answer_md = 'By bank transfer. Upload your receipt and we switch the plan on after checking it.'
 where scope = 'plans' and question = 'How does bank-transfer billing work?';

update public.site_faqs set
  question = 'Is yearly billing cheaper?',
  answer_md = 'Yes. Pro costs {{price:pro:year}} a year, which is {{monthsfree:pro}} free compared with paying monthly.'
 where scope = 'plans' and question = 'Can I switch between monthly and annual?';

update public.site_faqs set
  answer_md = 'Pro adds certificates, hackathon and CTF tools, advanced team roles and the vendor marketplace, with higher limits: up to {{limit:pro:registrations}} registrations per event and {{limit:pro:events}} active events. The comparison table lists every module and limit.'
 where scope = 'plans' and question = 'What changes when I upgrade to Pro?';

update public.site_faqs set
  question = 'Do attendees need a plan?',
  answer_md = 'No. Attendees register on public events without an Avoeline plan.'
 where scope = 'plans' and question = 'Do attendees need a paid plan?';

update public.site_faqs set
  answer_md = 'Campus & Enterprise starts at {{price:enterprise}} a month. Tell us about your departments, clubs and events, and we bill by invoice or purchase order.'
 where scope = 'plans' and question = 'How do campus or enterprise deals work?';

insert into public.site_faqs (scope, question, answer_md, sort, visible)
select 'plans', q.question, q.answer, q.sort, true
  from (values
    ('Do you take a fee from tickets?', 'No. Attendees pay you directly.', 15),
    ('Are hackathon tools on the Free plan?',
     'No. Hackathon and CTF tools come with Pro and Campus & Enterprise.', 45)
  ) as q(question, answer, sort)
 where not exists (
   select 1 from public.site_faqs f where f.scope = 'plans' and f.question = q.question
 );

-- ── 3. CMS blocks ───────────────────────────────────────────────────────────

-- Replace one key of a block's published and draft JSON (only rows that have it).
create or replace function pg_temp.set_block_key(p_slug text, p_type text, p_key text, p_value jsonb)
returns void language sql as $$
  update public.site_blocks b
     set published = jsonb_set(coalesce(b.published, '{}'::jsonb), array[p_key], p_value, true),
         draft = jsonb_set(coalesce(b.draft, '{}'::jsonb), array[p_key], p_value, true),
         updated_at = now()
    from public.site_pages p
   where p.id = b.page_id and p.slug = p_slug and b.type = p_type;
$$;

create or replace function pg_temp.hide_block(p_slug text, p_type text)
returns void language sql as $$
  update public.site_blocks b
     set visible = false, updated_at = now()
    from public.site_pages p
   where p.id = b.page_id and p.slug = p_slug and b.type = p_type;
$$;

-- Home: pricing teaser leaked an editor note.
select pg_temp.set_block_key('home', 'pricing_teaser', 'body',
  to_jsonb('Start free. Upgrade when you need certificates, hackathon tools or higher limits.'::text));

-- Home hero: trust line from live limits; the example card says it is sample data.
select pg_temp.set_block_key('home', 'hero', 'trustLine',
  to_jsonb('Free for events up to {{limit:free:registrations}} registrations. No card needed. No ticket fee.'::text));
update public.site_blocks b
   set published = jsonb_set(b.published, '{command}', coalesce(b.published->'command', '{}'::jsonb) || jsonb_build_object(
         'badge', 'Sample data',
         'eventName', 'Sample event',
         'activity', jsonb_build_array(
           jsonb_build_object('kind', 'payment', 'text', 'Sample attendee · Student pass, PKR 1,000', 'time', 'Awaiting review'),
           jsonb_build_object('kind', 'join', 'text', 'Sample attendee · Full day pass, PKR 1,500', 'time', 'Confirmed'),
           jsonb_build_object('kind', 'scan', 'text', 'QR check-in opens at 09:00', 'time', 'Ready'))), true),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'home' and b.type = 'hero' and b.published ? 'command';

-- Home feature grid: the AI Planner does not read event data yet (doc 30 §6 item 3).
update public.site_blocks b
   set published = jsonb_set(b.published, '{items}', (
         select coalesce(jsonb_agg(case when i->>'title' = 'AI Planner'
           then i || jsonb_build_object('body', 'A planning assistant that helps you think through your event.')
           else i end order by ord), '[]'::jsonb)
           from jsonb_array_elements(b.published->'items') with ordinality as t(i, ord))),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'home' and b.type = 'feature_grid'
   and jsonb_typeof(b.published->'items') = 'array';

-- Home FAQ: cost answer with live numbers; email answer covers personal Gmail too.
update public.site_blocks b
   set published = jsonb_set(b.published, '{items}', (
         select coalesce(jsonb_agg(case
             when i->>'question' = 'What does it cost?' then i || jsonb_build_object('answer',
               'Free is PKR 0 for events up to {{limit:free:registrations}} registrations. Pro is {{price:pro}} a month and Campus & Enterprise starts at {{price:enterprise}} a month. See Plans for what each includes.')
             when i->>'question' = 'Can I send emails from my own address?' then i || jsonb_build_object('answer',
               'Yes. Connect your Google account and invitations and confirmations to your attendees go out from it. Google''s own sending limits apply.')
             else i end order by ord), '[]'::jsonb)
           from jsonb_array_elements(b.published->'items') with ordinality as t(i, ord))),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'home' and b.type = 'faq'
   and jsonb_typeof(b.published->'items') = 'array';

-- Partners: invented statistics and the escrow "trust protocol" are not real features.
select pg_temp.hide_block('partners', 'stats_strip');
select pg_temp.hide_block('partners', 'steps');
select pg_temp.set_block_key('partners', 'logo_wall', 'body', to_jsonb(''::text));
select pg_temp.set_block_key('partners', 'audience_tabs', 'title', to_jsonb('Two ways to partner'::text));
select pg_temp.set_block_key('partners', 'audience_tabs', 'body',
  to_jsonb('We work with campus societies, vendors and sponsors who serve events in Pakistan.'::text));
select pg_temp.set_block_key('partners', 'audience_tabs', 'tabs', jsonb_build_array(
  jsonb_build_object('icon', 'UN', 'title', 'Campus societies and universities',
    'body', 'Bring your chapters, departments and officers onto one workspace with shared records and approvals.',
    'bullets', jsonb_build_array('Department and club hierarchy', 'Staff roles per event', 'Exportable event records'),
    'ctaHref', '#partner-apply', 'ctaLabel', 'Register a campus chapter', 'imageUrl', ''),
  jsonb_build_object('icon', 'VN', 'title', 'Vendors and service providers',
    'body', 'List your services, answer quote requests with itemized offers and manage bookings.',
    'bullets', jsonb_build_array('Service catalog and packages', 'Itemized quotes and counter-offers', 'Booking records'),
    'ctaHref', '/auth/signup?plan=vendor_free', 'ctaLabel', 'List your services', 'imageUrl', '')));
select pg_temp.set_block_key('partners', 'feature_grid', 'title', to_jsonb('What partners get'::text));
select pg_temp.set_block_key('partners', 'feature_grid', 'body', to_jsonb(''::text));
select pg_temp.set_block_key('partners', 'feature_grid', 'items', jsonb_build_array(
  jsonb_build_object('icon', 'Vendors', 'span', '', 'tags', jsonb_build_array(), 'imageUrl', '',
    'title', 'Vendor profiles', 'body', 'Organizers find vendor profiles by category.'),
  jsonb_build_object('icon', 'Quotes', 'span', '', 'tags', jsonb_build_array(), 'imageUrl', '',
    'title', 'Quote requests', 'body', 'Requests with clear scopes and itemized replies.'),
  jsonb_build_object('icon', 'Sponsors', 'span', '', 'tags', jsonb_build_array(), 'imageUrl', '',
    'title', 'Sponsor records', 'body', 'Sponsor and partner tiers and logos on event pages.'),
  jsonb_build_object('icon', 'Certs', 'span', '', 'tags', jsonb_build_array(), 'imageUrl', '',
    'title', 'Partner branding', 'body', 'Certificates and event pages can carry partner branding when the organizer adds it.')));

-- About: plain description of Aroxes, no unproven badges.
select pg_temp.set_block_key('about', 'lineage', 'title', to_jsonb('Part of Aroxes'::text));
select pg_temp.set_block_key('about', 'lineage', 'body',
  to_jsonb('Aroxes is the company behind Avoeline. Avoeline is live. Distroline, a sister product, is in development.'::text));
select pg_temp.set_block_key('about', 'lineage', 'highlights', jsonb_build_array('Built in Lahore, Pakistan'));

-- Contact: no SLA, 24/7 or "FBR ready" promises; one confirmed mailbox (D4).
select pg_temp.hide_block('contact', 'stats_strip');
update public.site_blocks b
   set published = jsonb_set(b.published, '{items}', (
         select coalesce(jsonb_agg(i || jsonb_build_object(
             'email', 'info@aroxes.com',
             'badge', case ord when 1 then 'Campus' when 2 then 'Enterprise' else 'Support' end)
           order by ord), '[]'::jsonb)
           from jsonb_array_elements(b.published->'items') with ordinality as t(i, ord))),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'contact' and b.type = 'support_tiers'
   and jsonb_typeof(b.published->'items') = 'array';
update public.site_blocks b
   set published = b.published || jsonb_build_object(
         'address', E'Aroxes\nLahore, Pakistan',
         'emergencyTitle', 'Event-day help',
         'emergencyBody', 'Running an event today and need help? Email info@aroxes.com with the subject EVENT DAY and your event link.',
         'emergencyLine', '',
         'emergencyCtaLabel', 'Email us →',
         'emergencyCtaHref', 'mailto:info@aroxes.com?subject=EVENT%20DAY',
         'communityHref', '',
         'communityLabel', ''),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'contact' and b.type = 'contact_hub';

-- Keep the CMS editor's draft equal to what is now published for every block touched.
update public.site_blocks b
   set draft = b.published
  from public.site_pages p
 where p.id = b.page_id
   and p.slug in ('home', 'partners', 'about', 'contact')
   and b.published is not null
   and b.updated_at > now() - interval '1 minute';

-- ── 4. /plans CMS page (hero, FAQ title, closing banner editable by the owner) ──

insert into public.site_pages (slug, title, status, seo, published_at)
values ('plans', 'Plans', 'published', jsonb_build_object(
          'title', 'Pricing: Free, Pro and Campus plans in PKR | Avoeline',
          'description', 'Start free with up to {{limit:free:registrations}} registrations per event. Pro {{price:pro}} a month, Campus from {{price:enterprise}}. No ticket fee.'),
        now())
on conflict (slug) do nothing;

insert into public.site_blocks (page_id, type, sort, visible, draft, published)
select p.id, v.type, v.sort, true, v.data, v.data
  from public.site_pages p
  cross join (values
    ('hero', 10, jsonb_build_object(
       'headline', 'Simple prices in rupees. No cut from your tickets.',
       'subheadline', 'Start free. Upgrade when you run events often. Prices exclude applicable taxes.')),
    ('faq', 20, jsonb_build_object('title', 'Frequently asked questions', 'items', jsonb_build_array())),
    ('cta', 30, jsonb_build_object(
       'variant', 'buttons',
       'headline', 'Running a university network or a conference series?',
       'body', 'We help departments, clubs and multi-event organizers with setup, invoicing and rollout.',
       'primaryCta', jsonb_build_object('label', 'Talk to us', 'href', '/contact?topic=enterprise'),
       'secondaryCta', jsonb_build_object('label', 'See all features', 'href', '/features')))
  ) as v(type, sort, data)
 where p.slug = 'plans'
   and not exists (select 1 from public.site_blocks b where b.page_id = p.id);

-- ── 5. Privacy policy: hosting is AWS now, not Vercel (new version; old ones stay) ──

with doc as (
  select d.id, v.body_md, v.version
    from public.legal_documents d
    join public.legal_document_versions v on v.id = d.current_version_id
   where d.slug = 'privacy' and v.body_md like '%Vercel%'
), ins as (
  insert into public.legal_document_versions (document_id, version, body_md, change_summary, effective_date)
  select doc.id,
         (select max(version) + 1 from public.legal_document_versions where document_id = doc.id),
         replace(doc.body_md,
           'Hosting, database, email and payment tools (for example Vercel, Supabase, Resend, Google), under contract.',
           'Hosting on Amazon Web Services (Lightsail, Sydney); database and file storage on Supabase (Sydney); platform email through Resend; and the Google services you connect. Each works under contract.'),
         'Service providers: hosting moved from Vercel to Amazon Web Services.',
         current_date
    from doc
  returning id, document_id
)
update public.legal_documents d
   set current_version_id = ins.id
  from ins
 where d.id = ins.document_id;
