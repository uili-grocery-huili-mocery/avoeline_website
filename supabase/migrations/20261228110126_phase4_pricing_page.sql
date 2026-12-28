-- Phase 4 (doc 30 §9): the new price page. Data only — no table changes.
-- Every price and limit in this text is a token ({{price:…}}, {{limit:…}}, {{mlimit:…}},
-- {{monthsfree:…}}) filled from the plan and module_limits rows, so the owner can change
-- a price in Admin → Plans and every page follows. Owners edit the words in
-- Admin → Website (pages, FAQs) and Admin → Plans (highlights).

-- ── 1. Plan cards ───────────────────────────────────────────────────────────

-- Event Pass goes public, between Free and Pro. Its limit lines (one event, 1,000
-- registrations, 5 GB, 10 seats, emails) are generated from plan_limits.
-- It is bought from an event after sign-up, so the button goes to plain sign-up.
update public.subscription_plans
   set is_public = true,
       sort_order = 5,
       cta_label = 'Choose Event Pass',
       cta_href = '/auth/signup',
       billing_note = 'Paid once. Buy it from your event after you sign up.',
       highlight_features = array[
         'Everything in Free, plus every full module for one event',
         'Hackathon and CTF tools',
         'Your own certificate design for everyone',
         '90 days, and at least 7 days after your event ends (180 days maximum)'
       ]
 where key = 'event_pass';

update public.subscription_plans
   set highlight_features = array[
         'Tickets, tiers, promo codes and payment proof review',
         'QR tickets and check-in',
         'Invites, access codes and guest list',
         'Teams, up to {{mlimit:sponsors_basic}} sponsors and a simple expense list',
         '{{mlimit:certificates}} certificates per event, with a small Avoeline mark',
         '{{mlimit:vendor_store}} open vendor quote requests',
         '{{mlimit:ai_planner}} AI Planner messages a month'
       ]
 where key = 'free';

update public.subscription_plans
   set highlight_features = array[
         'Every live module, full level',
         'Pay yearly: {{price:pro:year}}, which is {{monthsfree:pro}} free'
       ]
 where key = 'pro';

update public.subscription_plans
   set highlight_features = array[
         'Everything in Pro',
         'One department and up to 10 club workspaces',
         'Help with setup and a named contact',
         'Bank transfer or purchase order'
       ]
 where key = 'enterprise';

-- ── 2. /plans page: SEO, hero and the three text blocks ─────────────────────

update public.site_pages
   set seo = coalesce(seo, '{}'::jsonb) || jsonb_build_object(
         'title', 'Pricing: Free, Event Pass, Pro and Campus in PKR | Avoeline',
         'description', 'Start free with {{limit:free:registrations}} registrations per event. '
           || 'Event Pass {{price:event_pass}} once, Pro {{price:pro}} a month, '
           || 'Campus from {{price:enterprise}}. No ticket fee.'),
       updated_at = now()
 where slug = 'plans';

update public.site_blocks b
   set draft = b.draft || jsonb_build_object('subheadline',
         'Start free. Pay once for a big event, or monthly if you run events often. Prices exclude applicable taxes.'),
       published = coalesce(b.published, b.draft) || jsonb_build_object('subheadline',
         'Start free. Pay once for a big event, or monthly if you run events often. Prices exclude applicable taxes.'),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'plans' and b.type = 'hero';

-- Text blocks, read in order by the /plans layout: 1st summary (under the hero),
-- 2nd the "pick only the modules" heading and intro, 3rd the email note.
insert into public.site_blocks (page_id, type, sort, visible, draft, published)
select p.id, 'rich_text', v.sort, true, v.body, v.body
  from public.site_pages p
 cross join (values
   (11, jsonb_build_object('title', 'Summary', 'markdown',
     'Avoeline has four plans: Free ({{price:free}}), Event Pass ({{price:event_pass}} for one event), '
     || 'Pro ({{price:pro}} a month) and Campus & Enterprise (from {{price:enterprise}} a month). '
     || 'Every plan includes registration, ticket tiers, promo codes, payment proof review, QR tickets '
     || 'and check-in. Avoeline takes no fee from tickets.')),
   (12, jsonb_build_object('title', 'Or pick only the modules you need', 'markdown',
     'Stay on Free and add a module. Cancel any time.')),
   (13, jsonb_build_object('title', 'Email note', 'markdown',
     'Emails are sent from your own Google account, so Google''s limits apply too. Avoeline sends '
     || 'up to about 400 a day from a personal Gmail account and up to 1,500 a day from a paid Google '
     || 'Workspace account. Large sends are spread over several days.'))
 ) as v(sort, body)
 where p.slug = 'plans'
   and not exists (
     select 1 from public.site_blocks x where x.page_id = p.id and x.type = 'rich_text'
   );

-- ── 3. /plans FAQs (page and FAQ schema) ────────────────────────────────────

update public.site_faqs
   set answer_md = 'Free is {{price:free}}. Event Pass is {{price:event_pass}} for one event. '
         || 'Pro is {{price:pro}} a month or {{price:pro:year}} a year. Campus & Enterprise starts '
         || 'at {{price:enterprise}} a month. Prices exclude applicable taxes.',
       sort = 10, visible = true
 where scope = 'plans' and question = 'What does Avoeline cost?';

update public.site_faqs set sort = 15, visible = true
 where scope = 'plans' and question = 'Do you take a fee from tickets?';

update public.site_faqs
   set question = 'Are hackathon tools on Free?',
       answer_md = 'No. They come with Event Pass, Pro and Campus, or as a module.',
       sort = 19, visible = true
 where scope = 'plans' and question in ('Are hackathon tools on the Free plan?', 'Are hackathon tools on Free?');

update public.site_faqs set sort = 20, visible = true
 where scope = 'plans' and question = 'How do I pay?';

update public.site_faqs set sort = 24, visible = true
 where scope = 'plans' and question = 'Do attendees need a plan?';

-- Replaced by the list in doc 30 §9.2; hidden, not deleted, so the owner can bring them back.
update public.site_faqs set visible = false
 where scope = 'plans'
   and question in ('Is yearly billing cheaper?', 'What changes when I upgrade to Pro?',
                    'How do campus or enterprise deals work?');

insert into public.site_faqs (scope, question, answer_md, sort, visible)
select 'plans', v.q, v.a, v.s, true
  from (values
    ('Should I buy an Event Pass or Pro?',
     'Event Pass suits one big event with sign-ups over two or three months. Pro suits regular events. '
     || 'If your whole event fits inside one month, one month of Pro costs less.', 16),
    ('Can I buy only one module?',
     'Yes. Stay on Free and add a module by the month or year.', 17),
    ('Can I give certificates on Free?',
     'Yes, up to {{mlimit:certificates}} per event with a small Avoeline mark.', 18),
    -- Account plans have no automatic 30-day read-only period yet; this says only what is
    -- built: modules and Event Passes that end are read-only for 30 days.
    ('What happens if I stop paying?',
     'Your data stays. A module or Event Pass that ends can still be opened, but not changed, for '
     || '30 days, and issued certificates can still be verified.', 21),
    ('What if my plan ends during an event?',
     'Your live event keeps working until it is over.', 22),
    ('What happens when storage is full?',
     'New organizer uploads stop until you free space or upgrade. Attendees can still send payment proofs.', 23)
  ) as v(q, a, s)
 where not exists (
   select 1 from public.site_faqs f where f.scope = 'plans' and f.question = v.q
 );

-- ── 4. Home and Features ────────────────────────────────────────────────────

-- Home cost FAQ = the first plans FAQ (doc 30 §9.3). Only that item changes.
update public.site_blocks b
   set draft = jsonb_set(b.draft, '{items}', (
         select coalesce(jsonb_agg(
                  case when i->>'question' = 'What does it cost?'
                       then i || jsonb_build_object('answer',
                         'Free is {{price:free}}. Event Pass is {{price:event_pass}} for one event. '
                         || 'Pro is {{price:pro}} a month or {{price:pro:year}} a year. Campus & Enterprise '
                         || 'starts at {{price:enterprise}} a month. Prices exclude applicable taxes.')
                       else i end order by ord), '[]'::jsonb)
           from jsonb_array_elements(b.draft->'items') with ordinality as t(i, ord))),
       published = jsonb_set(b.published, '{items}', (
         select coalesce(jsonb_agg(
                  case when i->>'question' = 'What does it cost?'
                       then i || jsonb_build_object('answer',
                         'Free is {{price:free}}. Event Pass is {{price:event_pass}} for one event. '
                         || 'Pro is {{price:pro}} a month or {{price:pro:year}} a year. Campus & Enterprise '
                         || 'starts at {{price:enterprise}} a month. Prices exclude applicable taxes.')
                       else i end order by ord), '[]'::jsonb)
           from jsonb_array_elements(b.published->'items') with ordinality as t(i, ord))),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'home' and b.type = 'faq'
   and jsonb_typeof(b.draft->'items') = 'array'
   and jsonb_typeof(b.published->'items') = 'array';

-- Home pricing section: same cards as /plans; the body no longer names a single upgrade path.
update public.site_blocks b
   set draft = b.draft || jsonb_build_object('body',
         'Start free. Pay once for a big event, or monthly if you run events often.'),
       published = coalesce(b.published, b.draft) || jsonb_build_object('body',
         'Start free. Pay once for a big event, or monthly if you run events often.'),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'home' and b.type = 'pricing_teaser';

update public.site_blocks b
   set draft = b.draft || jsonb_build_object('subheadline',
         'Avoeline has 11 modules on one free event workspace. Nine are live. Ushers and AI Designer are coming soon.'),
       published = coalesce(b.published, b.draft) || jsonb_build_object('subheadline',
         'Avoeline has 11 modules on one free event workspace. Nine are live. Ushers and AI Designer are coming soon.'),
       updated_at = now()
  from public.site_pages p
 where p.id = b.page_id and p.slug = 'features' and b.type = 'hero';
