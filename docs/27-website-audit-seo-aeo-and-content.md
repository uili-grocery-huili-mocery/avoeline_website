# 27 — Avoeline public website: audit, SEO/AEO plan and complete page content

Checked 27 Dec 2026 on https://avoeline.aroxes.com (live fetch, no cache). Inputs: the live pages, the Honhaar MOU, the competitor/roadmap doc, the "simple words" doc and the organizer QA report (20 Dec).

**Scope inspected:** Home, Features, Plans, Events list, one Event detail (CodeStorm Hackathon), About, Partners, Contact, Privacy/Legal, Verify, robots.txt, sitemap.xml, header and footer links. Not inspected: Terms, Organizer agreement, Content rights as separate URLs (they appear to share the /privacy and /legal document), the other two event pages, signed-in screens.

**Limits (read this):**
- Text, markup and metadata were checked. I did **not** measure Core Web Vitals, rankings, search volume, indexing status or backlinks. Anything about speed or ranking is a recommendation to measure, not a finding.
- Visual UI/UX was judged from page structure, one narrow-window screenshot (872 px) and the QA report, not a full design review at all breakpoints.
- Keyword ideas below are **unvalidated**. Check them in Search Console and a keyword tool before committing.

**Rules for all copy in this file** (from CLAUDE.md and the MOU):
1. Say only what is shipped. Anything "coming soon" is labelled so. Raast auto-confirmation, WhatsApp messaging, escrow and Ushers are **not** live: do not claim them.
2. Organizer-to-attendee email goes through the organizer's connected Google account. Do not write that Avoeline emails attendees on the organizer's behalf from its own domain.
3. No invented numbers, customers, advisors or testimonials. Use "4 events" only if it is true and you want to show it.
4. Honhaar (or any client) is named publicly only after **written approval** (MOU section 4, Intellectual property and branding).
5. Use PKR everywhere (the site mixes "Rs" and "PKR").

---

## Part 1 — Audit

### 1.1 Priority fixes (do these first)

| # | Priority | Finding | Evidence | Fix | Verify |
|---|---|---|---|---|---|
| 1 | P0 | **Invented or unsupported claims** on Partners and About | Partners: "140+ Active Campus Societies, PKR 82M+ Capital Disbursed, 320,000 Attendees Checked-in, 99.4% Partner Satisfaction", "Direct Escrow Protection", "Escrow-backed society plans", "stake-based settlement engine (demo)". Home and About say "4 events hosted". About: "360° Compliance", "High-Availability Edge". Contact: "FBR ready". Competitor doc says there is no traction data and no payment handling beyond manual proof review. | Delete all of it (replacement copy in Part 3). Re-add only numbers you can show from the database, with a date. | Search the site for "escrow", "disbursed", "140", "320,000", "99.4", "FBR", "360" and get zero hits. |
| 2 | P0 | **Visible CMS/admin text leaks to visitors** | "Prices and feature highlights come from the Plans tab in the owner dashboard" (Home); "Managed in the owner Website FAQ tab", "follow the plan's included_modules", "live catalog" (Plans); "edit any card in Website → Pages", "editable CMS example", "Live Escrow Telemetry Example" (Partners). | Remove all editor-facing strings from rendered output. Keep editor hints in the admin UI only. | Search for "owner dashboard", "Website", "CMS", "included_modules", "catalog". |
| 3 | P0 | **Pricing contradicts itself** | Home: Enterprise "PKR 14,999 /month". Plans: Enterprise "Custom Quote". Plans table caps Pro and Enterprise both at 1,500 emails/day. | Decide one Enterprise model. Copy below uses "Custom quote". Show a different cap for Enterprise or say "Same daily cap as Pro, higher monthly volume". | Home and Plans show the same Enterprise price text. |
| 4 | P0 | **Privacy policy is a draft with placeholders, shown publicly** | /privacy: "This outline is a product draft — counsel should finalize…", "[legal entity, address]", "[periods]", "[commission terms]", "[eligibility rules]", "[Add regulator or complaint information…]". Google OAuth verification and trust both need a finished policy. | Fill the placeholders (entity name, address, retention periods, commission terms). Remove the "draft" sentence only after legal review. Template in Part 3.9. | No square brackets on /privacy or /terms. |
| 5 | P0 | **FAQ structured data does not match the visible FAQ (Home)** | Visible Qs: cost, attendee accounts, bank proof, many clubs, own email, data ownership. JSON-LD FAQPage Qs: cost, bank-transfer billing, monthly/annual, what changes with Pro, attendee paid plan, campus deals. | Generate FAQ JSON-LD from the same data that renders the visible FAQ. Also: the "monthly or annual" answer talks about a toggle that does not exist on Plans. | Rich Results Test shows the same questions as the page. |
| 6 | P1 | **Event schema is incomplete and points to a different URL** | CodeStorm JSON-LD: `offers` has no `price`, `url` is `/e/{id}` while the page is `/events/{id}`, `startDate` is date-only, organizer is the generic "Avoeline Events", no `endDate` time. | Fix per Part 2.4. | Rich Results Test: Event valid, no price warning. |
| 7 | P1 | **Wrong or misleading event facts on public pages** (from QA and my fetch) | Tier price shown instead of ticket price (C-13); "Original price" with no strikethrough (C-14, H-10); registration close shown a day early (H-10); competition page says "Prize details announced by the organizer" while the event description says "PKR 1.5 million in prizes"; "Rs" vs "PKR"; empty "Organizer" heading and hero image without alt (H-10). | Fix in the event module (doc 22/24/26). Public template in Part 3.5. | Compare the public page against the dashboard for price, close time and prizes. |
| 8 | P1 | **Duplicate legal pages** | /privacy, /legal (and likely /terms, /organizer-agreement, /content-rights) all return the same four-document page; /privacy has H1 "Compliance & Governance Suite" and the same content as /legal. | One URL per document, own title, own H1, canonical to itself; /legal becomes a short hub with links. | Each URL has unique title and H1. |
| 9 | P1 | **/support is a dead end for visitors** | Footer link "Support" redirects to the sign-in page (`/auth/signin?next=/support`). | Public /support (or /help) with contact and FAQ; signed-in tickets can live behind it. | Open /support signed-out and see content. |
| 10 | P1 | **Sitemap is thin and noisy** | 12 URLs, identical `lastmod` for all (2026-12-21), `changefreq`/`priority` (ignored by Google). Missing: the 3 public events, /verify, /support. Includes /legal, which duplicates /privacy. | Generate from the database: every public event URL with its real `lastmod`. Drop changefreq/priority. | Sitemap lists all public events; Search Console shows them discovered. |
| 11 | P1 | **Canonical and robots missing on dynamic pages** | /events and /events/{id} return no canonical and no robots meta in the fetched metadata (static pages have both). | Add `<link rel="canonical">` on every page, self-referencing. Keep filter URLs (`?category=`, `?when=`, `?price=`) canonical to /events or noindex them. | View source on each page type. |
| 12 | P2 | **Weak title tags and generic OG image** | "Features — Avoeline", "Plans — Avoeline", "Contact — Avoeline", "About — Avoeline"; event page title is only the event name. Every page uses `/brand/og-default.png`. Support/sign-in uses a different default title ("Event Management Platform"). | New titles in Part 2.2. Event OG image = event banner (already used on event pages; keep). | Search results preview and social share cards. |
| 13 | P2 | **Heading and alt issues** | Home: first headings after H1 are H3 ("Registrations") before any H2. Home event cards: 2 of 5 images have empty alt. Event page: hero image with no alt. | Fix order (H1 > H2 > H3) and add alt text. | Lighthouse accessibility / heading outline. |

### 1.2 What is relevant and what is not

**Keep (relevant to the audience and true):**
- Hero promise: "Your form is only the first step" and the 4-step flow (registration, payment review, confirmation, QR check-in). It matches the real product.
- The Features page: it is accurate, labels "Coming soon" honestly and groups modules sensibly. Best page on the site.
- Plans: Free / Pro / Enterprise with comparison table.
- Data ownership answer ("You do. The organizer is the controller; Avoeline is the processor.") — a real differentiator; give it its own section.
- Verify-a-certificate flow and the events directory.
- Controller/processor structure and Google Limited Use statement in the privacy policy.

**Remove or rewrite (not relevant, not provable, or off-brand):**
- Partners page statistics, escrow, "Trust Protocol", "Live Escrow Telemetry", "Automated Variable Keeping", "Capital Disbursed".
- About: "Part of the Aroxes distributed computing and logistics lineage" (confusing; Aroxes builds Avoeline and Distroline). "Operational fabric", "Cryptographic Integrity", "Localized Fintech Integration", "Radical Club Transparency" are jargon for simple things (see rewrites). The three named advisors (Zubair Arshad, Dr. Naila Qureshi, Hamza Baig): **keep only if they are real, have agreed, and have a public role you can verify**; otherwise remove. I could not verify them.
- Contact: "Editorial desk & concierge", "Live response SLA < 120 mins", "24/7 Ops Global coverage", "FBR ready" — commitments you have not made. Replace with a stated response time you can meet.
- Home: "Example event / Live logs" card showing named people. It is labelled "Example" but looks like live data. Use obviously fictional names and a clear "Sample" label, or a real screenshot.
- Home: "4 Events Hosted" as a hero stat. Four is a weak proof point and `disambiguatingDescription: "4 Events Hosted"` in JSON-LD is not a description.
- "3 verified events" on /events: say what "verified" means or remove.
- Stock Unsplash images on Partners (generic, unrelated to Pakistan events).

**Missing (relevant but absent):**
- Use-case pages for the three real audiences: hackathons/CTF, university societies, conferences.
- A plain "How payment proof works" explanation and "Who owns attendee data" section.
- A real support/help page, a certificate verification explainer, and a "Compare" page against Google Forms + WhatsApp + spreadsheets.
- A /vendors landing page (vendor marketplace is a Pro module but has no public explanation beyond one line).
- A short "Case studies" slot (empty until a client approves in writing).

### 1.3 UI/UX issues

Confirmed from page text and markup unless marked.

1. **Hero stat and mock card** look like live data (see above). Mobile: the mock card sits mid-page (screenshot at 872 px); keep it, but label it "Sample".
2. **Plans repeated on Home and Plans with different copy and prices.** One source of truth, rendered in both places.
3. **Free plan wording**: "Email invites (plan daily cap)" on Home vs "100/day" on Plans. Say the number on both.
4. **"Check-in & Ushers" is "Coming soon" but Home sells "QR check-in".** Both can be true (QR scan is live, multi-device Ushers is not). Add one line: "QR scanning is live. Multi-device Ushers is coming soon."
5. **Events page**: category chips show only "Corporate" and "Technology"; there is no "Hackathon" chip even though a Hackathon exists; price chips fine. "Open schedule" label in the top-right is unclear. Add chips for Hackathon, Conference, Workshop, Campus; add City.
6. **Event cards** use `_next/image` at `w=3840` for card thumbnails (huge for a 400 px card). *Likely* slow on mobile data; measure with Lighthouse and set `sizes`.
7. **Event detail**: "Register your squad" is the H2 for the form; sections "Event atmosphere & past highlights" and "Organizer" can render empty (QA H-10). Hide empty sections. Competition cards need description, rules, prizes and close time on each (only BuildFest has them today).
8. **Per-competition "Apply" and "Track details"** both visible; keep, but make "Apply" the only primary button.
9. **Footer "Support"** is a login wall (see 1.1 #9). Footer lacks a Verify link and a City/Use-case group.
10. **Contact**: three emails (campus@, enterprise@, info@) — I could not verify that campus@ and enterprise@ mailboxes exist. Confirm before publishing. All three "Select topic" links point to `?topic=sales` or `?topic=support`; campus and enterprise share one topic.
11. **Date and price formats**: "Rs 3,500" vs "PKR 4,000"; "7 Jan 2027" vs "Jan 7, 2027" (Home vs Events). Pick `7 Jan 2027` and `PKR 3,500`.
12. **Dark mode toggle** exists (good). Check contrast of the pale "Example" chip and grey metadata text (not measured).
13. **Legal page**: one very long page with anchors; add a short table of contents and separate URLs.

---

## Part 2 — SEO and AEO plan

### 2.1 Positioning (one sentence used across the site)

> **Avoeline is event management software for universities, tech communities and competition organizers in Pakistan: registration, payment-proof review, QR check-in, verifiable certificates and hackathon/CTF tooling in one workspace.**

Audience order: university societies and departments, hackathon/CTF organizers, conference and workshop organizers, vendors. Differentiator (from the competitor doc, framed as fact you can state): it runs a conference **and** a hackathon/CTF in the same system, and the organizer keeps the attendee data.

### 2.2 Titles, descriptions and H1 per page

Title ≤ 60 characters; description ≤ 155. Brand at the end.

| URL | Title | Meta description | H1 |
|---|---|---|---|
| / | Event Management Software for Pakistan — Avoeline | Run registration, payment review, QR check-in and certificates in one place. Built for university societies, hackathons and conferences. Free plan. | Run every event, from sign-up to certificate. |
| /features | Event Features: Tickets, QR Check-in, Certificates — Avoeline | Every Avoeline module for organizers and vendors: registration, payment proof review, QR check-in, hackathons, certificates and a vendor marketplace. | Everything an event needs, in one workspace. |
| /plans | Pricing: Free, Pro and Campus Plans in PKR — Avoeline | Start free. Pro is PKR 4,999 per month with certificates and hackathon tools. Campus and Enterprise are quoted. Pay by bank transfer. | Simple plans for every event size. |
| /events | Upcoming Events in Pakistan — Avoeline | Browse conferences, hackathons and campus events. Register in minutes and keep your QR ticket and certificates in one place. | Discover conferences, hackathons and campus events. |
| /events/{id} | {Event name} — {City}, {Date} | Avoeline | First 150 characters of the organizer's short description, then city and date. | {Event name} |
| /use-cases/hackathons (new) | Hackathon and CTF Management Software — Avoeline | Run teams, phases, tasks, CTF flags, judges and live scoreboards with registration, check-in and certificates in one workspace. | Run a hackathon or CTF without stitching tools together. |
| /use-cases/university-societies (new) | Event Software for University Societies — Avoeline | Departments and clubs in one tree: staff roles, event approvals, QR check-in, certificates and exportable records. | Event software built for university societies. |
| /use-cases/conferences (new) | Conference Registration and Check-in Software — Avoeline | Ticket tiers, promo codes, payment proof review, QR check-in, sponsors and certificates for conferences and workshops. | Run a conference from first ticket to last certificate. |
| /verify | Verify a Certificate — Avoeline | Check that an Avoeline certificate is genuine. Enter the code printed on the certificate. | Verify a certificate |
| /about | About Avoeline — Built in Lahore by Aroxes | Avoeline is built by Aroxes in Lahore for the people who run events. See what we build and how we handle your data. | Built for the people who actually run events. |
| /partners | Partner with Avoeline — Campuses, Vendors, Sponsors | Apply as a campus chapter or a vendor. Applications are reviewed by the Avoeline team. | Partner with Avoeline. |
| /contact | Contact Avoeline — Sales, Campus and Support | Talk to the Avoeline team about campus plans, enterprise invoicing or event-day support. | Get in touch with the Avoeline team. |
| /support (public) | Help and Support — Avoeline | Answers about registration, payment proof, QR check-in and certificates, plus how to contact support. | How can we help? |
| /privacy, /terms, /organizer-agreement, /content-rights | Privacy Policy / Terms of Service / Organizer Agreement / Content and Certificate Rights — Avoeline | One short sentence each | Matching H1, no "Compliance & Governance Suite" |

### 2.3 Keyword targets (unvalidated)

Volume and difficulty are **unmeasured**. Use as a starting list to test in Search Console / a keyword tool.

- Primary: event management software Pakistan · event registration software · QR code event check-in · online certificate verification
- Competition: hackathon management platform · CTF platform for universities · hackathon registration and judging software
- Campus: university society event management · college event registration form with payment proof
- Local intent: events in Lahore · tech events Pakistan · hackathons in Pakistan (these belong to the Events directory and each event page, not marketing pages)
- Question forms (AEO): "how to run a hackathon", "how to verify a certificate online", "how to check in attendees with QR codes", "how to accept bank transfer payments for event tickets".

### 2.4 Structured data

Generate all JSON-LD from the same data that renders the page.

**Organization + WebSite (site-wide, in the layout):**
```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://avoeline.aroxes.com/#org",
      "name": "Avoeline",
      "url": "https://avoeline.aroxes.com",
      "logo": "https://avoeline.aroxes.com/brand/logo.png",
      "email": "info@aroxes.com",
      "parentOrganization": { "@type": "Organization", "name": "Aroxes", "url": "https://aroxes.com" },
      "address": { "@type": "PostalAddress", "addressLocality": "Lahore", "addressCountry": "PK" },
      "sameAs": ["<LinkedIn page>", "<Instagram page>"]
    },
    { "@type": "WebSite", "@id": "https://avoeline.aroxes.com/#site", "url": "https://avoeline.aroxes.com", "name": "Avoeline", "publisher": { "@id": "https://avoeline.aroxes.com/#org" } }
  ]
}
```
Only add `sameAs` links that exist. Use the real logo URL. Do not add `aggregateRating` (no reviews).

**SoftwareApplication (Home and Plans):**
```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "Avoeline",
  "applicationCategory": "BusinessApplication",
  "operatingSystem": "Web",
  "description": "Event management software for registration, payment-proof review, QR check-in, certificates and hackathons.",
  "offers": [
    { "@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "PKR" },
    { "@type": "Offer", "name": "Pro", "price": "4999", "priceCurrency": "PKR",
      "priceSpecification": { "@type": "UnitPriceSpecification", "price": "4999", "priceCurrency": "PKR", "billingDuration": "P1M" } }
  ]
}
```
Remove `disambiguatingDescription: "4 Events Hosted"`.

**Event (each event page):**
```json
{
  "@context": "https://schema.org",
  "@type": "Event",
  "name": "CodeStorm Hackathon 2027",
  "description": "<same text as the meta description>",
  "startDate": "2027-03-06T09:00:00+05:00",
  "endDate": "2027-03-07T21:00:00+05:00",
  "eventStatus": "https://schema.org/EventScheduled",
  "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
  "location": { "@type": "Place", "name": "Arfa Software Technology Park (Arfa Tower), floors 9 and 10",
    "address": { "@type": "PostalAddress", "streetAddress": "346-B Ferozepur Road", "addressLocality": "Lahore", "addressCountry": "PK" } },
  "image": ["<banner 16:9>", "<banner 4:3>", "<banner 1:1>"],
  "organizer": { "@type": "Organization", "name": "<the real organizer, not 'Avoeline Events'>", "url": "<organizer page>" },
  "offers": { "@type": "Offer", "url": "https://avoeline.aroxes.com/events/7ac7a54d-b0e4-4e2c-9330-f90be1b4d5fe",
    "price": "0", "priceCurrency": "PKR", "availability": "https://schema.org/InStock",
    "validFrom": "<registration opens, ISO 8601>" }
}
```
Rules: `offers.url` must equal the page URL; use the base ticket price (not the tier price) or one Offer per tier; use real start/end times with the Pakistan offset; `availability` = `SoldOut` when capacity is full, `PreOrder` before registration opens. Event times in the CodeStorm example above are placeholders: fill from the event record. For hackathons with competition fees, add one `Offer` per competition or describe fees in `description`.

**FAQPage:** only where the visible page shows the same Q&A (Home, Plans, /support). **BreadcrumbList:** event pages (Home > Events > {name}), use-case pages. **Do not** mark up the legal pages with FAQ schema.

### 2.5 Technical SEO

- **robots.txt**: current rules are sensible (private areas disallowed, sitemap declared). Keep. Note `Disallow: /clubs` also blocks any future public club pages; if you plan public club pages, use a different private prefix.
- **Sitemap**: build dynamically (see 1.1 #10). Split into `sitemap-pages.xml` and `sitemap-events.xml` once events grow.
- **Canonical**: self-referencing on every indexable page; filter parameters on /events canonicalise to /events.
- **noindex**: sign-in, support redirect target, sign-up with `?plan=` and `?billing=` parameters, any `/auth/*`. Sign-up URLs with parameters should canonicalise to /auth/signup.
- **Event lifecycle**: ended events stay up (they build trust) with an "Event ended" banner and `eventStatus` unchanged; cancelled = `EventCancelled`; do not 404 them. Add "Past events" to /events.
- **Images**: descriptive alt on every image; request card thumbnails at card width; WebP is already used.
- **Internal links**: Home links to the three use-case pages, Features, Plans, Verify. Each use-case page links to the relevant Features section and Plans. Event pages link back to /events and to the organizer.
- **Core Web Vitals**: measure with PageSpeed Insights and Search Console field data; nothing is claimed here.
- **Search Console**: the `google-site-verification` meta exists; confirm both the domain and URL-prefix properties are verified, submit the sitemap, and watch the "Pages" report for "Duplicate without user-selected canonical" on /legal vs /privacy.

### 2.6 AEO (answer-engine) checklist

1. Each page opens with a **2–3 sentence plain definition** that can be quoted on its own (included in Part 3).
2. Questions are real questions, answered in the first sentence, then detail. Keep answers 40–80 words.
3. One fact, one wording, everywhere: price, caps, "Free unlimited free registrations", data ownership. Contradictions across pages (see 1.1 #3) make assistants hedge or pick a wrong one.
4. Tables for plan comparison and "how it works" (already good on Plans).
5. Visible "Last updated" dates on Plans, Features and legal pages.
6. Named entity facts in plain text: "Avoeline is built by Aroxes in Lahore, Pakistan."
7. Optional: publish `/llms.txt` with a short description of the site and links to Features, Plans, Events, Verify and Support. Treat it as low-cost and unproven; it is not a ranking factor.
8. Public, crawlable how-to guides (Part 3.10) targeting the question forms above.
9. Do not hide text answers inside images or tabs that render only after interaction.

### 2.7 Measurement (what to track; no forecast)

Search Console clicks/impressions per page type, indexed pages vs sitemap count, event pages indexed, sign-ups by landing page, organic sessions to /events and /features, branded vs non-branded queries, and whether assistants cite Avoeline for the question forms in 2.3 (manual spot checks monthly).

---

## Part 3 — Complete page content

Write these as the source copy. `[Button]` = a button. Items in `{braces}` come from the database. Everything is English; add Urdu later as a separate project (the competitor doc puts Arabic in the second half of 2027).

### 3.1 Home (/)

**Eyebrow:** Publish. Register. Check in. Follow up.

**H1:** Run every event, from sign-up to certificate.

**Sub:** Avoeline handles what happens after someone fills your form: payment proof review, confirmation, QR check-in and certificates. One workspace for university societies, hackathons and conferences in Pakistan.

[Get started free] [Browse events]

**Proof strip (four items, all true today):** Free plan with unlimited free registrations · QR check-in · Verifiable certificates · Hackathons and CTFs

**Sample card** (label it "Sample data"): a registrations list with invented names, for example "Sample Attendee · Student pass, PKR 1,000 · Awaiting review", "Sample Attendee · Full day pass, PKR 1,500 · Confirmed", "QR check-in opens at 09:00 · Ready".

**H2: What happens after someone signs up**
> Your form collects names. Avoeline runs the rest of the event.

1. **Registration.** Custom questions collect attendee details and the ticket they choose.
2. **Payment review.** The attendee uploads their bank-transfer proof. You check it beside their signup before confirming.
3. **Confirmation.** The attendee receives a ticket with a QR code by email.
4. **QR check-in.** Scan at the door and watch arrivals update live.

[See all features]

**H2: Built for three kinds of events**
- **Hackathons and CTFs.** Teams, phases, timed tasks, hashed CTF flags, judges by private invite and a live scoreboard per competition. [Hackathon tools →](/use-cases/hackathons)
- **University societies.** Departments and clubs in one tree, staff roles, and records you can export when a council asks. [For societies →](/use-cases/university-societies)
- **Conferences and workshops.** Ticket tiers, promo codes, sponsors, certificates and check-in. [For conferences →](/use-cases/conferences)

**H2: Tools for every stage**
- **Events and ticketing.** Free or paid events, tiers, promo codes and seat limits that the server enforces.
- **Registrations and records.** Custom fields, approvals and attendee history, with CSV import.
- **Clubs and departments.** Societies, tenures and department oversight in one workspace.
- **Vendor marketplace.** Find vendors, request quotes and manage bookings. *(Pro and above.)*
- **Certificates.** Design a template, issue in bulk, and let anyone verify a certificate by its code.
- **AI Planner.** A planning assistant that helps you think through your event.
- *Coming soon:* Ushers and multi-device check-in, sponsor invoicing, website builder, API access.

**H2: A workspace for every role**
- **Organizers:** create events, sell tickets, run your team and follow up with attendees.
- **Universities and clubs:** societies, officers and department oversight.
- **Vendors:** list services, send quotes and manage bookings.
- **Attendees:** register quickly and keep your QR ticket and certificates together.

**H2: Upcoming public events** — {three nearest featured events: image with alt "{event name} banner", date, city, price or Free, [Register]} · [View all upcoming events →]

**H2: Your data stays yours**
> You run the event, so you own the attendee data. The organizer is the data controller and Avoeline is the processor. We do not sell attendee lists. You can export your records at any time. Emails to your attendees go out through your own connected Google account.

[Read the privacy policy]

**H2: Plans that scale with your community** — Free, Pro, Campus & Enterprise cards (exact copy in 3.3, same data source). [Compare all features →]

**H2: Frequently asked questions** (identical to the FAQ JSON-LD; 6 items)

1. **What is Avoeline?** Avoeline is event management software built in Lahore by Aroxes. It handles registration, payment-proof review, QR check-in, certificates and hackathon tools for organizers, university societies and vendors.
2. **What does it cost?** There is a free plan with unlimited free registrations. Pro is PKR 4,999 per month. Campus and Enterprise plans are quoted. See Plans for what each includes.
3. **Do attendees need an account?** No. Attendees register with the details the organizer asks for. An optional account helps them manage tickets and certificates.
4. **How does bank-transfer payment work?** The organizer shares transfer instructions. The attendee uploads a receipt. The organizer approves it in a review queue, and the ticket is confirmed.
5. **Can I send emails from my own address?** Yes. Connect your Google account and invitations and confirmations to your attendees go out from it. Google's sending limits apply.
6. **Who owns the attendee data?** You do. The organizer is the controller and Avoeline is the processor. Export anytime. We do not sell attendee lists.

**Closing CTA — H2:** Publish your first event in minutes.
Registration, payment review, QR check-in and certificates, ready from day one. [Get started free] [See plans]

### 3.2 Features (/features)

Keep the current page structure (it is accurate). Changes:

**H1:** Everything an event needs, in one workspace.
**Intro (add a quotable definition):** Avoeline is a set of modules for running events: registration and ticketing, access control, teams, hackathon competitions, certificates, sponsors, vendors and analytics. Each plan includes a set of modules, and anything marked "Coming soon" is not available yet. *Last updated {date}.*

Add one line under "Check-in & Ushers" (Coming soon): "QR scanning of tickets works today. Multi-device check-in with checkpoints and on-ground staff is coming soon."

Add one line under "Registration & Ticketing": "Attendees pay by bank transfer and upload proof; you approve it before a seat is confirmed. Online card or Raast payments are not available yet." *(Delete this sentence the day Raast ships.)*

Add under "Certificates": "Anyone can check a certificate at /verify using its code."

Add a "Frequently asked questions" block at the bottom (3 items: What is included in Free? What does Pro add? What is not available yet?) with matching FAQ schema.

### 3.3 Plans (/plans)

**H1:** Simple plans for every event size.
**Sub:** Start free. Upgrade when you need certificates, hackathon tools or the vendor marketplace. Campus and enterprise plans are quoted.

**Free — PKR 0 / month.** For club workshops and small community events. Free forever for core organizer tools.
Unlimited free registrations · QR gate scanning · Custom sign-up questions · Basic analytics · Email invites (100 per day) · Public event page · Event dashboard, teams, sponsors, AI Planner.
[Get started free]

**Pro — PKR 4,999 / month.** (Most popular) For growing societies, conferences and competitive summits. Billed by bank transfer with an invoice.
Everything in Free · Verifiable digital certificates · Hackathon and CTF tools · Advanced teams and roles · Higher email caps (1,500 per day) · Vendor marketplace · Priority bank-transfer clearance.
[Upgrade to Pro]

**Campus & Enterprise — Custom quote.** Multi-department tenancy and volume procurement. Billed by bank transfer or purchase order.
Department and club hierarchy · Custom module bundles · Priority onboarding · Higher monthly email and storage volume · Campus SSO options *(only if the option exists today; otherwise delete)* · A named contact.
[Talk to the campus team]

**Comparison table:** keep the existing table. Fix: show different email caps for Enterprise or add a note that the daily cap matches Pro. Mark SSO as "On request".

**H2: How billing works** — Paid plans are billed by bank transfer with an invoice. After sign-up you receive payment instructions and your plan unlocks when payment is approved. *(Remove the "monthly/annual toggle" answer unless the toggle exists.)*

**FAQ (visible and in schema):** What does it cost? · How does bank-transfer billing work? · What changes when I upgrade to Pro? · Do attendees need a paid plan? (No.) · How do campus or enterprise deals work? · Is there a fee per ticket? *(Answer truthfully today: "Avoeline does not take a fee per ticket at the moment. Your plan covers the platform." Update if per-ticket fees are introduced.)*

**Footer note:** Prices are in Pakistani rupees. *Last updated {date}.*

### 3.4 Events directory (/events)

**H1:** Discover conferences, hackathons and campus events.
**Sub:** Register for events run on Avoeline. Sign in later to collect your tickets and certificates.
**Filters:** Type (All, Conference, Hackathon, Workshop, Campus) · When (Upcoming, This weekend, This month, Past) · Price (All, Free, Paid) · City.
**Spotlight card:** event image (alt = event name + "banner"), date, city, "From PKR {x}" or "Free", short description, [Register now] [View schedule].
**List:** cards with date, city, name, 1-line description, price, [Register].
**Empty state:** "No events match these filters. Clear filters or check back soon."
**Block: Verify a certificate** — "Have a certificate from an Avoeline event? Enter its code to check it." [Verify →]
**Block: Organizing?** — "Create your event free." [Create your event] [See plans]

Replace "3 verified events" with a count only: "{n} upcoming events". Remove "Open schedule".

### 3.5 Event detail template (/events/{id})

Order: title and key facts → register → competitions (if hackathon) → agenda → speakers → sponsors → about → location → organizer → FAQ.

- **H1:** {Event name}
- **Facts row:** {date range, with start/end time and "PKT"} · {venue, city} · {Free / From PKR x} · {capacity left only if limited} · {format}
- **Registration card (H2: Register):** price = base ticket price; tiers shown with discounted price crossed out and an "until {date}" label; promo field; "Registration closes {date, time}". For hackathons the H2 is "Register your team" and a selector shows which competition is chosen. States come from `getRegistrationState()`: Opens soon / Open / Closed / Full / Ended, with the correct time zone.
- **Competitions (H2: Competitions):** for each: name, short description, team size, fee, prizes ("PKR 1,000,000 total" only if configured; otherwise omit the line, do not write "announced by the organizer" when the page elsewhere states a prize pool), rules in a collapsible block, registration close date, [Apply]. Remove the duplicate "Track details" link or make it secondary.
- **Agenda (H2: Agenda):** grouped by day; each item has time, title, speaker, hall.
- **Speakers, Sponsors:** list with logos and links; hide the section if empty.
- **About this event (H2):** organizer's description.
- **Location (H2):** venue, address, map link, directions note.
- **Organizer (H2: Organized by):** name, short bio, contact link. Hide the section if empty.
- **Event FAQ:** only if the organizer filled it in.
- **Meta description (generated):** "{Event name} — {type} in {city} on {date}. {first sentence of short description} Register on Avoeline."
- **Alt text:** hero = "{Event name} banner"; gallery = organizer caption or "{Event name} photo {n}".
- **Footer line:** "Event page powered by Avoeline."

### 3.6 About (/about)

**H1:** Built for the people who actually run events.

**Intro (quotable):** Avoeline is event management software built in Lahore by Aroxes. It is made for university societies, tech communities and competition organizers who run events with forms, chat groups, bank-transfer screenshots and spreadsheets, and want one place for all of it.

[Get started free] [Browse events]

**H2: The problem**
Running one event often means juggling several tools: a form for sign-ups, WhatsApp for questions, screenshots for payments, a printed list at the door and a mail-merge for certificates. When something changes, every list is out of date.

**H2: What Avoeline does about it**
- **One record per attendee** from registration to certificate.
- **Payment proof review** beside each signup, so you confirm with the evidence in front of you.
- **QR check-in** that updates the arrivals list as people walk in.
- **Certificates** that anyone can verify online with a code.
- **A clear record** of registrations, payment decisions and check-ins that you can export.

**H2: How we handle your data**
You run the event, so the attendee data is yours. The organizer is the controller; Avoeline is the processor. We do not sell attendee lists, and platform marketing is opt-in. When you connect Google, we use it only for the features you turn on and never for advertising. [Read the privacy policy]

**H2: Part of Aroxes**
Aroxes is the company behind Avoeline. Avoeline is live. Distroline, a sister product, is in development.
*(Keep "Distroline" only if you are comfortable naming it publicly. Do not describe either product as "distributed computing".)*

**H2: Who we are**
Founded by Sheharyar Rana, Founder & CEO of Aroxes, an event organizer who has led large university and government events in Punjab. *(Confirm what you want to say publicly; the MOU lists the role as "Founder & CEO".)*
{Optional: advisors — publish only real, confirmed advisors with a verifiable role and their permission. Otherwise omit the section.}

**H2: Based in Lahore**
Avoeline is built in Lahore, Pakistan. Contact: info@aroxes.com.

**CTA:** Ready to run your next event on Avoeline? [Get started free] [Contact us]

### 3.7 Partners (/partners)

**H1:** Partner with Avoeline.
**Sub:** We work with campus societies, vendors and sponsors who serve events in Pakistan. Applications are reviewed by the Avoeline team. Expected reply: 2 working days *(set a time you can keep)*.

**H2: Two ways to partner**
- **Campus societies and universities.** Bring your chapters, departments and officers onto one workspace with shared records and approvals. Includes: department and club hierarchy, staff roles, sponsor records per event, exportable reports. [Register a campus chapter]
- **Vendors and service providers.** List your services, answer quote requests with itemized offers and manage bookings. Includes: service catalog, quote templates, counter-offers, portfolio on your public profile. [List your services]

**H2: What partners get**
- Vendor profiles that organizers can find by category.
- Quote requests with clear scopes and itemized replies.
- Sponsor and partner records on event pages, with tiers and logos.
- Certificates and event pages that can carry partner branding where the organizer enables it.

**H2: Sponsors**
Sponsor tiers and logos appear on the event page. Sponsor invoicing is coming soon.

**H2: Apply**
Short form: name, organization, partner type (campus chapter / vendor / sponsor), city, website or social link, message. Applications go to info@aroxes.com.

Delete: the statistics row, "Trust Protocol", escrow, "Live Escrow Telemetry", stock photos. If vendor payments are ever held by Avoeline, that needs its own legal and payment-provider work (the competitor doc recommends not holding funds).

### 3.8 Contact (/contact)

**H1:** Get in touch with the Avoeline team.
**Sub:** Ask about campus plans, enterprise invoicing, vendor listings or event-day help.

- **Campus and university partnerships:** societies, departments and multi-chapter rollouts. campus@aroxes.com *(confirm the mailbox exists)*
- **Enterprise and invoicing:** custom plans, purchase orders and multi-society billing. enterprise@aroxes.com *(confirm)*
- **General support:** product questions, account help and day-of-event questions. info@aroxes.com

**Response time:** "We reply within one working day, Monday to Saturday." *(Choose a promise you will keep. Do not publish a 120-minute SLA or "24/7 ops" unless staffed.)*

**Form:** Name · Email · Phone (optional) · Topic (Campus, Enterprise, Vendor, Support, Other) · Organization · Event date (optional) · Message. Consent line: "We use your details only to answer your enquiry."

**H3: Lahore** — Aroxes, Lahore, Pakistan. *(Add a street address only if you want visitors.)*
**H3: Event-day help** — "Running an event today and need help? Email info@aroxes.com with the subject EVENT DAY." *(Only if monitored.)*

Remove: "Editorial desk & concierge", "FBR ready", "Global coverage".

### 3.9 Legal pages

One URL per document, each with its own H1 and a "Version and effective date" line; /legal is a hub with four links and one sentence each.

**/privacy (H1: Privacy Policy)** — keep the existing structure (1.1–1.11, controller/processor split, Google Limited Use statement). Required changes:
- 1.1: "Aroxes operates Avoeline. Legal entity: {registered name}, {registered address}, Lahore, Pakistan. Contact: info@aroxes.com."
- 1.8: state real periods, for example "Account data: kept while your account is active and deleted within {x} days after closure. Registration data: kept as the organizer decides, and deleted or returned when the organizer closes the event workspace and no legal hold applies. Backups roll off within {x} days." *(Fill numbers from what the system actually does.)*
- 1.10: add the regulator/complaint route for Pakistan after counsel confirms the applicable law.
- 1.11: replace "described in the published version history" with real subsections for Cookies, Children, International transfers (hosting regions are on Vercel and Supabase) and Changes.
- Remove the "product draft — counsel should finalize" sentence only after counsel signs off.
- Link the data-request form clearly.

**/terms (H1: Terms of Service)** — fill "[eligibility rules]" and "[commission terms]". If there is no commission today, say "Avoeline charges no per-ticket fee at present."
**/organizer-agreement (H1: Organizer Agreement)** — keep the sections on role and compliance, payments and refunds, account security.
**/content-rights (H1: Content, Media and Certificate Rights)** — keep licences and takedown; add the takedown email.

> **Not legal advice.** Have counsel review the filled policies before publishing. The MOU also says its own execution details "should receive legal review".

### 3.10 New pages

#### /use-cases/hackathons

**H1:** Run a hackathon or CTF without stitching tools together.
**Definition:** Avoeline manages the whole hackathon in one workspace: registration and teams, phases and timed tasks, CTF flags, judges and a live scoreboard for each competition, with check-in and certificates at the end.

**H2: What you can run**
- Several competitions inside one event, each with its own fee, team size, rules, prizes and registration close date.
- Phases and tasks with their own windows, plus file or link submissions.
- CTF challenges with flags stored as hashes, and optional hints with a points cost.
- Judges invited by private link; a per-competition scoreboard that shows team, points and progress.
- Tab-close monitoring as a warning tool (it is **not** a browser lockdown).

**H2: Before and after** — a two-column table: *Google Form + chat group + spreadsheet* vs *Avoeline*.

**H2: What is not included yet**
Per-team challenge servers, dynamic scoring and Docker sandboxing are not available. Avoeline suits university and community CTFs and hackathons today.

**H2: FAQ**
- *Can I run a CTF on Avoeline?* Yes: flag challenges, hints, phases and a live scoreboard. It does not provide per-team challenge instances.
- *Is hackathon support in the free plan?* Hackathon and CTF tools are included in Pro and above.
- *Can I run a conference and a hackathon in one event?* Yes.
[Start free] [Compare plans]

#### /use-cases/university-societies

**H1:** Event software built for university societies.
**Definition:** Avoeline lets a university keep departments and clubs in one tree, with staff roles for each event and records the society can export when the council asks.

**H2: What societies use it for**
- A department oversees clubs; each club runs its own events.
- Registration with roll-number or department fields, approvals and payment-proof review.
- QR check-in and certificates, with online verification.
- Records of registrations, payment decisions and check-ins.

**H2: Getting started**
1. Create an account and your first event on the free plan.
2. Add your team and assign roles.
3. Publish the event page and share the link.
4. Talk to us about a campus plan when several societies want to join.
**FAQ:** Do students need an account? (No.) Can a department see all its clubs' events? (Yes, with Campus plans.) Who owns the data? (The organizer.)

#### /use-cases/conferences

**H1:** Run a conference from first ticket to last certificate.
**Definition:** Avoeline handles ticket tiers, promo codes, payment-proof review, QR check-in, sponsors and certificates for conferences and workshops.
**Sections:** Tickets and offers (one offer per registration; tiers; promos with eligibility rules) · Payment proof · Agenda and speakers · Sponsors · Check-in · Certificates · Reports.
**FAQ:** Can I sell paid tickets? (Yes, by bank transfer with proof review.) Can I offer discounts? (Yes, tiers and promo codes; one offer applies per registration.) Can I show sponsors on the event page? (Yes.)

#### /verify (rewrite)
**H1:** Verify a certificate.
**Body:** Enter the code printed on the certificate (for example AVO-K7Q4M2) or open the verification link. If the certificate is genuine you will see the holder's name, the event and the issue date.
**Form:** one field, [Verify]. **Result states:** Valid / Not found / Revoked with plain-language messages.
**Below:** "How verification works" (two sentences) and "Organizers: issue certificates →".

#### /support (public)
**H1:** How can we help?
**Sections:** Contact (info@aroxes.com, form) · Quick answers (registering, uploading payment proof, QR ticket not arriving, finding a certificate, verifying a certificate) · For organizers (connecting Google, publishing an event, approving payments) · Status of "Coming soon" features. Signed-in users get a "My tickets" shortcut.

#### /vendors (new landing)
**H1:** Get booked by event organizers.
**Body:** List your services, answer quote requests with itemized offers and manage bookings. Profiles carry portfolio images and videos. Vendor listing is free; organizers need Pro to use the marketplace. *(Confirm vendor pricing before publishing.)*
[List your services]

#### Guides (blog) — first six articles
Each 600–900 words, answer-first, with an FAQ block, a "Last updated" date and a link to the matching feature.
1. How to run a hackathon at your university (a checklist, week by week)
2. How to set up a CTF for beginners
3. How to accept event payments by bank transfer and check them quickly
4. How to check in attendees with QR codes (and a manual backup plan)
5. How to issue certificates people can verify
6. Registration form questions that save time (roll number, department, team size)

#### Case studies slot
Leave empty and hidden. Template: *Event · Organizer · Date · Challenge · What they used · Result (with real numbers)*. Publish only with **written approval** from the client. For Honhaar: the MOU is for the National Coding & Robotics Championship on 25 January 2027, is described as currently used for testing, and its publicity clause requires prior written approval for case studies, testimonials and logo use. Do not name Honhaar or show its logo on the site until that approval exists, and fix the open question on the correct legal name ("Honhaar Leadership Program" vs "Honhaar Leadership Forum").

### 3.11 Global elements

**Header:** Features · Plans · Events · Use cases (menu: Hackathons, Societies, Conferences) · Partners · About · Contact · [Sign in] · [Get started]
**Footer:**
- Product: Features, Plans, Events, Verify a certificate
- Use cases: Hackathons, University societies, Conferences, Vendors
- Company: About, Partners, Contact, Support
- Legal: Privacy, Terms, Organizer agreement, Content rights
- Line: "Avoeline — event management for organizers, clubs, departments and vendors. An Aroxes company. Built in Lahore, Pakistan. info@aroxes.com"
**404 page:** "We could not find that page. Try Events, Features or Plans."
**Cookie note:** only if non-essential cookies are used; otherwise no banner.
**Default OG image:** a 1200×630 image with the logo and the one-sentence positioning; event pages keep their own banner.

---

## Part 4 — Implementation order for Cursor

1. **Remove false content** (1.1 #1, #2) and fix pricing consistency (#3). Same day.
2. **Legal**: fill placeholders, split URLs, finish with counsel (#4, #8). Needed for Google verification.
3. **Metadata and schema**: titles, descriptions, canonicals, FAQ and Event JSON-LD, dynamic sitemap (#5, #6, #10–#12, Part 2).
4. **Copy**: replace Home, About, Partners, Contact, Plans text with Part 3; add /support, /verify rewrite.
5. **New pages**: three use cases, /vendors, first guides.
6. **Event page quality**: price, close time, competition details, empty sections, alt text (#7, #13), tied to docs 22/24/26.
7. **Measure** (Search Console, PageSpeed) after two to four weeks and revisit keywords.

### Prompt to paste into Cursor

```
Read docs/27-website-audit-seo-aeo-and-content.md and CLAUDE.md.
Do Part 4 step 1 now: remove every unsupported claim and every admin/CMS string
listed in Part 1.1 items 1–3 from the public site (Home, Plans, Partners, About,
Contact). Replace copy using Part 3. Do not touch dashboards. Make Enterprise
pricing read "Custom quote" everywhere from one data source. Then run typecheck,
lint and tests, and list every file changed. Stop and ask before step 2.
```

## Open decisions for you

1. Enterprise: "Custom quote" or a fixed PKR 14,999/month (the Home page shows the latter today)?
2. Are the three advisors on About real and agreed? If not, remove them.
3. Do campus@ and enterprise@ mailboxes exist and who answers them? What response time will you promise?
4. Legal entity name and registered address for the privacy policy and terms.
5. Free plan: "unlimited free registrations" (site) versus "1 event, 100 attendees" (competitor doc describing current plans). Which is true? The site must match the product.
6. Do you want Distroline named publicly on About?
7. Written approval from Honhaar before any public mention.
