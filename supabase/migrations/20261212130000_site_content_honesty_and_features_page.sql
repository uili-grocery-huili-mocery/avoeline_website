-- Public site content pass for the Cobalt redesign (V2).
--
-- 1. Home: replaces claims that are not shipped (CLAUDE.md rule 11) — the NFC, RFID and
--    "Lifetime Digital Partner" trust chips, the "LIVE" dashboard with invented figures
--    (now a labelled example of the review queue), hero/steps/CTA copy from the design, the "Forecasting" AI card, the "Check-in App" tag
--    (the mobile scanner is coming soon) and the static "8+ countries" stat.
-- 2. About: the hard-coded stats (12+, 3,420+, 2,180+) now read live counters, which the
--    stats settings hide until they pass their thresholds.
-- 3. Adds the CMS "features" page: hero, organizer modules, vendor modules, CTA. The
--    module cards are filled live from the `modules` registry.
--
-- Non-destructive: every content update matches the original seeded value, so anything
-- the owner already edited in the CMS is left alone. Draft and published copies are
-- updated separately for the same reason.

-- ── 1. Home ───────────────────────────────────────────────────────────────────

do $$
declare
  home uuid := (select id from public.site_pages where slug = 'home');
  old_trust jsonb := '[
    {"name": "Fast Registration", "icon": "zap", "href": ""},
    {"name": "NFC Ticketing", "icon": "nfc", "href": ""},
    {"name": "RFID Tracking", "icon": "rfid", "href": ""},
    {"name": "Lifetime Digital Partner", "icon": "partner", "href": ""}
  ]';
  new_trust jsonb := '[
    {"name": "Fast registration", "icon": "zap", "href": ""},
    {"name": "QR check-in", "icon": "qr", "href": ""},
    {"name": "Verifiable certificates", "icon": "certificate", "href": ""},
    {"name": "Hackathons and CTFs", "icon": "trophy", "href": ""}
  ]';
  new_hero_copy jsonb := $j${
    "eyebrow": "Publish. Register. Check in. Follow up.",
    "headline": "Your form is only the first step.",
    "subheadline": "Avoeline runs what happens after someone signs up: payment review, confirmation, QR check-in and certificates, in one place.",
    "primaryCta": {"label": "Get started free", "href": "/auth/signup"},
    "secondaryCta": {"label": "Browse events", "href": "/events"}
  }$j$;
  new_command jsonb := $j${
    "title": "Registrations",
    "eventName": "Example event",
    "badge": "Example",
    "stats": [],
    "capacityLabel": "",
    "capacityValue": "",
    "capacityPercent": 0,
    "activity": [
      {"text": "Hamza Ali · Student pass, PKR 1,000", "time": "Awaiting review", "kind": "payment"},
      {"text": "Ayesha Khan · Full day pass, PKR 1,500", "time": "Confirmed", "kind": "join"},
      {"text": "QR check-in opens Dec 14, 09:00", "time": "Ready", "kind": "scan"}
    ],
    "footerNote": "",
    "alertLabel": "",
    "exportLabel": ""
  }$j$;
  new_steps jsonb := $j${
    "title": "What happens after someone signs up",
    "body": "The event workflow, from the first form to the door.",
    "items": [
      {"title": "Registration", "body": "Custom forms collect attendee details and ticket choice.", "icon": "01", "linkLabel": "", "href": ""},
      {"title": "Payment review", "body": "Check the proof beside the signup before you confirm.", "icon": "02", "linkLabel": "", "href": ""},
      {"title": "Confirmation", "body": "The attendee gets a ticket and QR code by email.", "icon": "03", "linkLabel": "", "href": ""},
      {"title": "QR check-in", "body": "Scan at the door and see arrivals live.", "icon": "04", "linkLabel": "See all features", "href": "/features"}
    ]
  }$j$;
  new_cta jsonb := $j${
    "headline": "Publish your first event in minutes.",
    "body": "Registration, payment review, QR check-in and certificates, ready from day one."
  }$j$;
  col text;
begin
  if home is null then
    return;
  end if;

  foreach col in array array['draft', 'published'] loop
    -- Trust chips.
    execute format(
      'update public.site_blocks set %1$I = jsonb_set(%1$I, ''{trustLogos}'', $1), updated_at = now()
       where page_id = $3 and type = ''hero'' and %1$I -> ''trustLogos'' = $2',
      col) using new_trust, old_trust, home;

    -- Hero copy and side panel (Cobalt design). The panel was a "LIVE" dashboard with
    -- invented figures; it becomes a labelled example of the review queue.
    execute format(
      $sql$update public.site_blocks
         set %1$I = %1$I || $2, updated_at = now()
       where page_id = $1 and type = 'hero'
         and %1$I ->> 'headline' = 'Run every event from one place.'$sql$,
      col) using home, new_hero_copy;
    execute format(
      $sql$update public.site_blocks
         set %1$I = jsonb_set(%1$I, '{command}', $2), updated_at = now()
       where page_id = $1 and type = 'hero'
         and %1$I -> 'command' ->> 'eventName' = 'Web 3.0 Conference'
         and %1$I -> 'command' ->> 'badge' = 'LIVE'$sql$,
      col) using home, new_command;

    -- Workflow steps.
    execute format(
      $sql$update public.site_blocks
         set %1$I = %1$I || $2, updated_at = now()
       where page_id = $1 and type = 'steps'
         and %1$I ->> 'title' = 'How it works'
         and %1$I ->> 'body' = 'From first publish to post-event certificates — four clear stages.'$sql$,
      col) using home, new_steps;

    -- Closing call to action.
    execute format(
      $sql$update public.site_blocks
         set %1$I = %1$I || $2, updated_at = now()
       where page_id = $1 and type = 'cta'
         and %1$I ->> 'headline' = 'Ready to run your next event seamlessly?'$sql$,
      col) using home, new_cta;

    -- Feature grid: AI card and check-in tags.
    execute format(
      $sql$update public.site_blocks b
         set %1$I = jsonb_set(b.%1$I, '{items}', (
               select jsonb_agg(
                 case
                   when e ->> 'title' = 'AI Operations'
                     and e ->> 'body' = 'Forecasting, session planning, and operational insights for growing teams.'
                   then e || '{"title": "AI Planner", "body": "Plan your event with an AI assistant that knows your schedule, tickets and teams.", "tags": []}'::jsonb
                   when e ->> 'title' = 'Events & Ticketing'
                     and e -> 'tags' = '["Check-in App", "Scanner"]'::jsonb
                   then e || '{"tags": ["QR check-in", "Payment review"]}'::jsonb
                   else e
                 end order by ord)
               from jsonb_array_elements(b.%1$I -> 'items') with ordinality t(e, ord))),
             updated_at = now()
       where b.page_id = $1 and b.type = 'feature_grid'
         and jsonb_typeof(b.%1$I -> 'items') = 'array'
         and exists (
           select 1 from jsonb_array_elements(b.%1$I -> 'items') e
           where (e ->> 'title' = 'AI Operations'
                  and e ->> 'body' = 'Forecasting, session planning, and operational insights for growing teams.')
              or (e ->> 'title' = 'Events & Ticketing'
                  and e -> 'tags' = '["Check-in App", "Scanner"]'::jsonb))$sql$,
      col) using home;

    -- Stats strip: drop the static "8+ countries" figure.
    execute format(
      $sql$update public.site_blocks b
         set %1$I = jsonb_set(b.%1$I, '{items}', coalesce((
               select jsonb_agg(e order by ord)
               from jsonb_array_elements(b.%1$I -> 'items') with ordinality t(e, ord)
               where not (e ->> 'key' = 'countries' and e ->> 'value' = '8+')), '[]'::jsonb)),
             updated_at = now()
       where b.page_id = $1 and b.type = 'stats_strip'
         and jsonb_typeof(b.%1$I -> 'items') = 'array'
         and exists (
           select 1 from jsonb_array_elements(b.%1$I -> 'items') e
           where e ->> 'key' = 'countries' and e ->> 'value' = '8+')$sql$,
      col) using home;

    -- Feature grid anchor used to be the only "Features" destination; point its steps
    -- link at the new page instead of the home anchor.
    execute format(
      $sql$update public.site_blocks b
         set %1$I = jsonb_set(b.%1$I, '{items}', (
               select jsonb_agg(
                 case when e ->> 'href' = '/#product' then e || '{"href": "/features"}'::jsonb else e end
                 order by ord)
               from jsonb_array_elements(b.%1$I -> 'items') with ordinality t(e, ord))),
             updated_at = now()
       where b.page_id = $1 and b.type = 'steps'
         and jsonb_typeof(b.%1$I -> 'items') = 'array'
         and exists (
           select 1 from jsonb_array_elements(b.%1$I -> 'items') e where e ->> 'href' = '/#product')$sql$,
      col) using home;
  end loop;
end $$;

-- ── 2. About stats ────────────────────────────────────────────────────────────

do $$
declare
  about uuid := (select id from public.site_pages where slug = 'about');
  live_items jsonb := '[
    {"key": "events_count", "label": "Events hosted", "value": ""},
    {"key": "active_organizers_count", "label": "Organizers", "value": ""},
    {"key": "certificates_count", "label": "Certificates issued", "value": ""}
  ]';
  col text;
begin
  if about is null then
    return;
  end if;
  foreach col in array array['draft', 'published'] loop
    execute format(
      $sql$update public.site_blocks b
         set %1$I = jsonb_set(b.%1$I, '{items}', $1), updated_at = now()
       where b.page_id = $2 and b.type = 'stats_strip'
         and exists (select 1 from jsonb_array_elements(b.%1$I -> 'items') e
                     where e ->> 'label' = 'Campus Reach' and e ->> 'value' = '12+')$sql$,
      col) using live_items, about;
  end loop;
end $$;

-- ── 3. Features page ──────────────────────────────────────────────────────────

insert into public.site_pages (slug, title, status, seo, published_at)
values (
  'features',
  'Features',
  'published',
  '{"title": "Features — Avoeline", "description": "Every Avoeline module for organizers and vendors: registration, check-in, competitions, certificates, sponsors and the vendor marketplace."}'::jsonb,
  now()
)
on conflict (slug) do nothing;

insert into public.site_blocks (page_id, type, sort, visible, draft, published, updated_at)
select p.id, b.type, b.sort, true, b.payload, b.payload, now()
from public.site_pages p
cross join lateral (
  values
    (
      'hero'::text,
      10,
      $hero${
        "headline": "Everything an event needs, in one workspace.",
        "subheadline": "From the first form to the last certificate, with your whole team working from the same record. Each plan includes a set of modules; anything marked coming soon is not available yet.",
        "eyebrow": "Features",
        "statusLine": "",
        "trustLine": "",
        "trustTitle": "",
        "trustLogos": [],
        "imageUrl": "",
        "imageAlt": "",
        "primaryCta": {"label": "Get started free", "href": "/auth/signup"},
        "secondaryCta": {"label": "Compare plans", "href": "/plans"},
        "tertiaryCta": {"label": "", "href": ""}
      }$hero$::jsonb
    ),
    (
      'module_catalog',
      20,
      $org${
        "eyebrow": "For organizers",
        "title": "Organizer modules",
        "body": "For event organizers, university societies, departments and clubs.",
        "audience": "organizer",
        "showPlans": true,
        "showComingSoon": true,
        "ctaLabel": "",
        "ctaHref": "",
        "items": []
      }$org$::jsonb
    ),
    (
      'module_catalog',
      30,
      $vendor${
        "eyebrow": "For vendors",
        "title": "Vendor modules",
        "body": "For caterers, decorators, AV teams and other suppliers who serve events.",
        "audience": "vendor",
        "showPlans": true,
        "showComingSoon": true,
        "ctaLabel": "Compare plans",
        "ctaHref": "/plans",
        "items": []
      }$vendor$::jsonb
    ),
    (
      'cta',
      40,
      $cta${
        "headline": "Start with the free plan.",
        "body": "Create an account, publish your first event and add modules when you need them.",
        "emailPlaceholder": "",
        "variant": "buttons",
        "kicker": "",
        "primaryCta": {"label": "Get started", "href": "/auth/signup"},
        "secondaryCta": {"label": "Talk to us", "href": "/contact"}
      }$cta$::jsonb
    )
) as b(type, sort, payload)
where p.slug = 'features'
  and not exists (select 1 from public.site_blocks x where x.page_id = p.id);
