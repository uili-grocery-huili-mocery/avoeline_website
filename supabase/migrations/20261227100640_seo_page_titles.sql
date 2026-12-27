-- Page titles and meta descriptions from doc 27 §2.2 (SEO), stored as CMS data so the
-- owner keeps editing them in Admin → Website → Pages → SEO. Update-only; adds an
-- "events" CMS page (SEO only, no blocks) so /events metadata is editable too.
-- Only the copy that is true today: no prices or limits are typed here.

update public.site_pages set seo = seo || jsonb_build_object(
  'title', 'Event Management Software for Pakistan — Avoeline',
  'description', 'Run registration, payment review, QR check-in and certificates in one place. Built for university societies, hackathons and conferences. Free plan.')
 where slug = 'home';

update public.site_pages set seo = seo || jsonb_build_object(
  'title', 'Event Features: Tickets, QR Check-in, Certificates — Avoeline',
  'description', 'Every Avoeline module for organizers and vendors: registration, payment proof review, QR check-in, hackathons, certificates and a vendor marketplace.')
 where slug = 'features';

update public.site_pages set seo = seo || jsonb_build_object(
  'title', 'About Avoeline — Built in Lahore by Aroxes',
  'description', 'Avoeline is built by Aroxes in Lahore for the people who run events. See what we build and how we handle your data.')
 where slug = 'about';

update public.site_pages set seo = seo || jsonb_build_object(
  'title', 'Partner with Avoeline — Campuses, Vendors, Sponsors',
  'description', 'Apply as a campus chapter, vendor or sponsor. Applications are reviewed by the Avoeline team.')
 where slug = 'partners';

update public.site_pages set seo = seo || jsonb_build_object(
  'title', 'Contact Avoeline — Sales, Campus and Support',
  'description', 'Talk to the Avoeline team about campus plans, enterprise invoicing, vendor listings or event-day support.')
 where slug = 'contact';

insert into public.site_pages (slug, title, status, seo, published_at)
values ('events', 'Events', 'published', jsonb_build_object(
          'title', 'Upcoming Events in Pakistan — Avoeline',
          'description', 'Browse conferences, hackathons and campus events. Register in minutes and keep your QR ticket and certificates in one place.'),
        now())
on conflict (slug) do nothing;
