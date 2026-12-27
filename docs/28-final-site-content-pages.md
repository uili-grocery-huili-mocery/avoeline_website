# 28 — Final website content: product and marketing pages

Replaces all dummy copy on https://avoeline.aroxes.com. Written 27 Dec 2026 for SEO and AEO. Companion file: `29-final-site-content-legal-and-guides.md` (support, legal pages, guides).

**How to use this file**
- Each page has: URL, title tag, meta description, H1, full body copy, FAQ (visible, and the same text goes in FAQ JSON-LD), internal links and schema notes.
- Schema, canonical, sitemap and technical fixes are in doc 27 (Part 2). Do not repeat them here.
- Copy only describes what the product does today (from the live Features page and the QA report). "Coming soon" items are labelled. Edit the **Config** table below if a fact changes, then update every page that uses it.
- Statistics: there are none. Do not add numbers (events hosted, users, satisfaction) until they come from the database, with a date.
- Brand voice: plain, direct, Pakistani campus and community context, no jargon. Prices in PKR. Dates as `7 Jan 2027`.

## Config (single source of truth for facts used below)

| Key | Value | Where used |
|---|---|---|
| Product one-liner | Event management software for universities, tech communities and competition organizers in Pakistan | Home, About, meta |
| Free plan | PKR 0/month, unlimited free registrations, 100 emails/day, 300 emails/month | Home, Plans, FAQ |
| Pro plan | PKR 4,999/month, 1,500 emails/day, 15,000 emails/month | Home, Plans, FAQ |
| Campus & Enterprise | Custom quote, 1,500 emails/day, 50,000 emails/month | Plans, Contact |
| Billing | Bank transfer with an invoice; plan unlocks after payment is approved | Plans, FAQ |
| Ticket fee | No per-ticket fee at present | Plans FAQ (change if this changes) |
| Support email | info@aroxes.com | everywhere |
| Campus / enterprise email | campus@aroxes.com, enterprise@aroxes.com (confirm they exist) | Contact |
| Response promise | One working day, Monday to Saturday (change to what you can keep) | Contact, Support |
| Coming soon | Ushers and multi-device check-in, sponsor invoicing, AI Designer, website builder, API access | Features, Home |
| Not available | Online card payments, Raast auto-confirmation, WhatsApp messages | Features, Plans FAQ |

If any value above is not true on the day you publish, fix the product or the table first.

---

## 1. Home — `/`

**Title:** Event Management Software for Pakistan — Avoeline
**Meta description:** Run registration, payment review, QR check-in and certificates in one place. Built for university societies, hackathons and conferences. Free plan available.

**Hero**
- Eyebrow: Publish. Register. Check in. Follow up.
- **H1: Run every event, from sign-up to certificate.**
- Sub: Avoeline handles what happens after someone fills in your form: payment proof review, confirmation, QR check-in and certificates. One workspace for university societies, hackathons and conferences in Pakistan.
- Buttons: **Get started free** · Browse events
- Trust line: Free plan with unlimited free registrations. No card needed.

**Quotable summary (plain paragraph under the hero, for answer engines)**
Avoeline is event management software built in Lahore by Aroxes. Organizers use it to publish an event page, take registrations, review bank-transfer payment proof, check people in with QR codes and issue certificates that anyone can verify. It also runs hackathons and CTF competitions, with teams, phases, tasks, judges and live scoreboards.

**Product preview:** a labelled screenshot ("Sample data") of the registrations list, using clearly fictional names.

### H2: What happens after someone signs up
Your form collects names. Avoeline runs the rest of the event.

1. **Registration.** Custom questions collect each attendee's details and the ticket they choose.
2. **Payment review.** The attendee uploads their bank-transfer receipt. You check it next to their signup before you confirm.
3. **Confirmation.** The attendee receives their ticket with a QR code by email.
4. **QR check-in.** Scan tickets at the door and watch arrivals update live.
5. **Certificates.** After the event, issue branded certificates. Anyone can check one on the verification page.

[See all features →]

### H2: Built for the events Pakistan's organizers actually run
- **Hackathons and CTFs.** Run several competitions inside one event. Each has its own fee, team size, rules, prizes and registration close date. Phases, timed tasks, hashed CTF flags, judges by private invite and a live scoreboard per competition. [Hackathon tools →]
- **University societies.** Keep departments and clubs in one tree, give staff exact permissions and export records when a council asks. [Event software for societies →]
- **Conferences and workshops.** Ticket tiers, promo codes, sponsors, agenda, speakers, QR check-in and certificates. [Conference software →]

### H2: Everything you need for the day, nothing you do not
- **Events and ticketing.** Free or paid events, ticket tiers, promo codes and seat limits that the server enforces.
- **Registrations and records.** Custom sign-up questions, approvals, attendee history and CSV import.
- **Access control.** Public, private, invite-only and hybrid events, with guest lists, invite links and access codes.
- **Teams and staff.** Staff teams with leads and join codes, plus custom roles with exact page permissions (Pro).
- **Sponsors and partners.** Sponsor tiers and logos on your event page.
- **Certificates.** A certificate designer, bulk issue and public verification by code (Pro).
- **Vendor marketplace.** Find vendors by category, request quotes, compare itemized offers and manage bookings (Pro).
- **Analytics.** Registrations over time, check-in rate and revenue actually paid.
- **AI Planner.** A chat assistant that helps you plan your event.

Coming soon: Ushers with multi-device check-in, sponsor invoicing, AI Designer, a website builder and API access.

### H2: A workspace for every role
- **Organizers** create events, sell tickets, run their team and follow up with attendees.
- **Universities and clubs** manage societies, officers and department oversight in one place.
- **Vendors** list services, send quotes and manage bookings.
- **Attendees** register quickly and keep their QR ticket and certificates together.

### H2: Upcoming public events
{Three nearest published events: banner (alt: "{Event name} banner"), date, city, "Free" or "From PKR {price}", button Register.} [View all upcoming events →]

### H2: Your attendee data stays yours
You run the event, so the attendee data belongs to you. You are the data controller and Avoeline is the processor. We do not sell attendee lists, and platform marketing is opt-in only. Emails to your attendees go out from your own connected Google account, not from a shared sender. You can export your records whenever you need them.
[Read how we handle data →]

### H2: Plans that grow with your community
{Render the three plan cards from the Plans page. Same data source.}
[Compare all plans →]

### H2: Frequently asked questions
**What is Avoeline?**
Avoeline is event management software built in Lahore by Aroxes. It handles registration, payment-proof review, QR check-in, certificates and hackathon tools for organizers, university societies and vendors.

**What does Avoeline cost?**
There is a free plan with unlimited free registrations. Pro costs PKR 4,999 per month and adds certificates, hackathon tools, advanced roles and the vendor marketplace. Campus and Enterprise plans are quoted. See the Plans page for the full comparison.

**Do attendees need an account?**
No. Attendees register with the details the organizer asks for. An optional account helps them keep their tickets and certificates in one place.

**How does bank-transfer payment work?**
The organizer shares transfer instructions on the event page. The attendee uploads a receipt. The organizer reviews it in an approval queue and confirms the seat. The ticket and QR code are then sent.

**Can I send emails from my own address?**
Yes. Connect your Google account and your invitations and confirmations go out from it. Google's daily sending limits apply, and Avoeline shows your plan's cap so you can schedule larger sends.

**Who owns the attendee data?**
You do. The organizer is the controller and Avoeline is the processor. You can export your data at any time and we do not sell attendee lists.

**Can I run a hackathon or CTF on Avoeline?**
Yes. You can run several competitions in one event, with teams, phases, timed tasks, CTF flags, hints, judges and a live scoreboard. These tools are included in Pro and above.

### Closing banner
**H2: Publish your first event in minutes.**
Registration, payment review, QR check-in and certificates, ready from day one. [Get started free] [See plans]

---

## 2. Features — `/features`

**Title:** Event Features: Tickets, QR Check-in, Certificates — Avoeline
**Meta description:** Every Avoeline module for organizers and vendors: registration, payment proof review, QR check-in, hackathons, certificates and a vendor marketplace.
**H1: Everything an event needs, in one workspace.**

**Intro:** Avoeline is a set of modules for running events: registration and ticketing, access control, teams, hackathon competitions, certificates, sponsors, vendors and analytics. Each plan includes a set of modules. Anything marked "Coming soon" is not available yet. *Last updated {date}.*

Buttons: Get started free · Compare plans

### H2: For organizers
For event organizers, university societies, departments and clubs.

**Run the event**

**Event Dashboard** — *Free, Pro, Campus & Enterprise*
Publish an event and see where it stands at a glance. Draft, publish and share a public event page. A getting-started checklist and next-step hints guide you. Live counts show registrations, seats and check-ins.

**Registration and Ticketing** — *Free, Pro, Campus & Enterprise*
One flow for registration forms, tickets and payment review. Add required questions to the form. Set ticket tiers, promo codes and seat limits; the server enforces them. Attendees upload payment proof, and you approve it before a seat is confirmed. Tickets carry a QR code and a short AVO code. Import attendees from CSV for free or paid events. Payment is by bank transfer with proof review. Online card and Raast payments are not available yet.

**Invites and Access** — *Free, Pro, Campus & Enterprise*
Decide exactly who can see and register for an event. Choose public, private, invite-only or hybrid. Use guest lists, invite links and access codes. Code checks on the public page are rate-limited to stop guessing.

**Check-in** — *QR scanning live; Ushers coming soon*
Scan attendee QR tickets at the door. Multi-device check-in with checkpoints and on-ground staff (Ushers) is coming soon.

**People and teams**

**Teams** — *Free, Pro, Campus & Enterprise*
Create staff teams with leads and join codes, and assign teams to events.

**Advanced Team Roles** — *Pro, Campus & Enterprise*
Custom positions with exact page permissions. Give access to one event or across your organization, with an expiry date. Use recruitment forms to find volunteers and staff.

**Competitions**

**Hackathon and CTF** — *Pro, Campus & Enterprise*
Run competitions with phases and timed tasks. Teams submit files or links, and judges review. Each competition has a live scoreboard. Invite judges through a private link. CTF flags are stored as hashes. Tab-close monitoring warns about suspicious behaviour; it is not a browser lockdown.

**Credentials**

**Certificates** — *Pro, Campus & Enterprise*
Design certificates from templates, bulk-issue them and email them to attendees. Anyone can verify a certificate with its code on the verification page. Certificate PDFs are generated when needed.

**Partners and vendors**

**Sponsors** — *Free, Pro, Campus & Enterprise*
Add sponsors and partners with tiers and logos. They appear on your public event page, and you keep a directory per event.

**Sponsor Invoicing** — *Coming soon*
Invoices and templates for sponsors.

**Vendor Marketplace** — *Pro, Campus & Enterprise*
Find vendors by category, request quotes, compare itemized offers, counter-offer and book. Leave reviews after the event.

**Insights and AI**

**Analytics** — *Free, Pro, Campus & Enterprise*
See registrations over time and per event, check-in rate, revenue actually paid and attendee feedback summaries.

**AI Planner** — *Free, Pro, Campus & Enterprise*
An AI chat that helps you plan your event.

**AI Designer** — *Coming soon*
AI-generated event designs.

**Platform**

**Website Builder** — *Coming soon.* A custom website for your event.
**API Access** — *Coming soon.* Programmatic access to your events.

### H2: For vendors
For caterers, decorators, AV teams and other suppliers who serve events.

- **Vendor Dashboard.** Your home for quote requests, bookings and profile strength.
- **Quotes.** Answer requests with itemized offers that include tax, discount and terms. Reuse quotation templates. Negotiate with counter-offers until both sides agree.
- **Services.** List services and packages with pricing.
- **Bookings.** Every confirmed booking and its status in one place.
- **Portfolio Highlights.** Show images and videos of your best work on your public profile.
- *Coming soon:* Event Marketing and Vendor Analytics.

### H2: Frequently asked questions
**What is included in the Free plan?**
The Free plan includes the event dashboard, registration and ticketing, invites and access, teams, sponsors, analytics, the AI Planner and QR check-in, with unlimited free registrations and 100 emails per day.

**What does Pro add?**
Pro adds verifiable certificates, hackathon and CTF tools, advanced team roles, the vendor marketplace, higher email limits and priority bank-transfer clearance.

**What is not available yet?**
Ushers and multi-device check-in, sponsor invoicing, AI Designer, the website builder and API access are coming soon. Online card payments, Raast auto-confirmation and WhatsApp messaging are not available.

Closing CTA: **Start with the free plan.** Create an account, publish your first event and add modules when you need them. [Get started] [Talk to us]

---

## 3. Plans — `/plans`

**Title:** Pricing: Free, Pro and Campus Plans in PKR — Avoeline
**Meta description:** Start free. Pro is PKR 4,999 per month with certificates and hackathon tools. Campus and Enterprise plans are quoted. Pay by bank transfer.
**H1: Simple plans for every event size.**
**Sub:** Start free. Upgrade when you need certificates, hackathon tools or the vendor marketplace. Campus and enterprise plans are quoted. All prices are in Pakistani rupees.

**Quotable summary:** Avoeline has three plans: Free (PKR 0), Pro (PKR 4,999 per month) and Campus & Enterprise (custom quote). Free includes unlimited free registrations and QR scanning. Pro adds certificates, hackathon tools, advanced roles and the vendor marketplace. Paid plans are billed by bank transfer with an invoice.

### Free — PKR 0 / month
For club workshops and small community events. Free for core organizer tools.
- Unlimited free registrations
- Event dashboard and public event page
- Custom sign-up questions
- QR gate scanning
- Invites and access codes
- Teams and sponsor directory
- Basic analytics and AI Planner
- Email invites: 100 per day, 300 per month

[Get started free]

### Pro — PKR 4,999 / month *(Most popular)*
For growing societies, conferences and competitive summits. Billed by bank transfer with an invoice.
- Everything in Free
- Verifiable digital certificates
- Hackathon and CTF tools: competitions, phases, tasks, judges, scoreboards
- Advanced team roles and recruitment forms
- Vendor marketplace
- Email invites: 1,500 per day, 15,000 per month
- Priority bank-transfer clearance

[Upgrade to Pro]

### Campus & Enterprise — Custom quote
For universities, departments and organizers with many events. Billed by bank transfer or purchase order.
- Everything in Pro
- Department and club hierarchy
- Custom module bundles
- Email invites: 1,500 per day, 50,000 per month
- Priority onboarding
- A named contact
- Campus single sign-on available on request

[Talk to the campus team]

### H2: Compare modules
{Render the module table: modules in rows, plans in columns. Check mark = included, dash = not included, "Soon" = coming soon.} Update the "Check-in" row to read "QR scanning: all plans. Ushers: Soon."

### H2: How billing works
1. Choose a plan and create your account.
2. Receive an invoice and bank-transfer instructions.
3. Transfer the amount and upload your receipt.
4. We approve it and your plan unlocks. Pro customers get priority clearance.

There is no per-ticket fee at present. Your plan covers the platform. Attendees never pay Avoeline; they pay your organization the ticket price you set.

### H2: Frequently asked questions
**What does Avoeline cost?**
Free is PKR 0. Pro is PKR 4,999 per month. Campus and Enterprise plans are quoted based on departments, events and email volume.

**How does bank-transfer billing work?**
Paid plans are settled by bank transfer. After you sign up you receive an invoice and payment instructions. Your plan unlocks when we approve your receipt.

**What changes when I upgrade to Pro?**
Pro adds certificates, hackathon and CTF tools, advanced team roles, the vendor marketplace and higher email limits.

**Do attendees need a paid plan?**
No. Attendees register on public events for free and pay only the ticket price the organizer sets.

**Is there a fee per ticket?**
No. Avoeline does not charge a per-ticket fee at present.

**How do campus and enterprise plans work?**
Tell us about your departments, clubs and events. We quote custom tenancy, email and storage volume and onboarding, then bill by invoice or purchase order.

**Can I cancel?**
Yes. Pro runs month to month. Stop paying and your account returns to Free at the end of the paid period; your event data stays available.
*(Confirm this matches your terms before publishing.)*

### Closing banner
**H2: Running a university network or a conference series?**
We help departments, clubs and multi-event organizers with tenancy, invoicing and rollout. [Speak with the campus team] [Explore the partner network]

*Last updated {date}.*

---

## 4. Events directory — `/events`

**Title:** Upcoming Events in Pakistan — Avoeline
**Meta description:** Browse conferences, hackathons and campus events. Register in minutes and keep your QR ticket and certificates in one place.
**H1: Discover conferences, hackathons and campus events.**
**Sub:** Register for events run on Avoeline. Sign in later to collect your tickets and certificates.

**Intro paragraph:** This directory lists public events published by organizers on Avoeline: tech conferences, hackathons, workshops and campus events across Pakistan. Pick an event to see its agenda, speakers, ticket price and registration deadline.

**Filters:** Type (All, Conference, Hackathon, Workshop, Campus) · When (Upcoming, This weekend, This month, Past) · Price (All, Free, Paid) · City.
**Counter:** {n} upcoming events.
**Spotlight:** the featured event with image, date, city, price, short description, buttons Register now and View schedule.
**Cards:** date, city, name, one-line description, price, Register.
**Empty state:** No events match these filters. Clear the filters or check back soon.

### H2: Verify a certificate
Have a certificate from an Avoeline event? Enter its code to check it is genuine. [Verify a certificate →]

### H2: Organizing an event?
Create your event for free: registration, payment review, QR check-in and certificates in one place. [Create your event free] [Explore plans]

### H2: Frequently asked questions
**How do I register for an event?** Open the event, choose a ticket and fill in the form. If the event is paid, upload your payment proof. You receive a ticket with a QR code by email once the organizer confirms.
**Do I need an account?** No, but an account helps you keep tickets and certificates in one place.
**Where do I find my ticket?** In the confirmation email. Signed-in attendees can also find it in their account.
**How do I get my certificate?** If the organizer issues certificates, you receive them by email. You can check any certificate on the verification page.

---

## 5. Event detail template — `/events/{id}`

Every public event page uses this layout. Text in braces comes from the organizer's event record.

- **Title tag:** `{Event name} — {City}, {Date} | Avoeline`
- **Meta description:** `{Event name} — {type} in {City} on {Date}. {First sentence of the short description} Register on Avoeline.`
- **H1:** {Event name}
- **Facts row:** {Date and time, PKT} · {Venue, City} · {Free or From PKR price} · {Seats left, only if capacity is limited} · {In person}
- **Lead paragraph (answer-first):** {Event name} is a {type} in {City} on {date}. {What it is, who it is for, what attendees get, one sentence each.}
- **H2: Register** (or **Register your team** for hackathons): ticket and tiers with the real price, discounted tiers with the old price crossed out and "until {date}", promo field, "Registration closes {date, time, PKT}". States: Opens soon · Open · Closed · Full · Ended.
- **H2: Competitions** (hackathons): per competition — name, what teams build, team size, fee, prizes, rules (collapsible), registration close date, [Apply].
- **H2: Agenda:** day tabs; time, title, speaker, hall.
- **H2: Speakers:** photo (alt "{Name}, {role}"), name, role, links.
- **H2: Sponsors and partners:** tier headings, logos with alt, links.
- **H2: About this event:** organizer's full description.
- **H2: Location and access:** venue, full address, map link, directions note.
- **H2: Organized by:** organizer name, short bio, contact link.
- **H2: Frequently asked questions** (organizer's FAQ; default set below if empty).
  - *How do I register?* Choose a ticket above and fill in the form. {If paid:} Upload your payment proof; the organizer will confirm your seat.
  - *Will I get a ticket?* Yes. Your ticket with a QR code is emailed after confirmation. Show it at the door.
  - *Will I get a certificate?* {Yes, if the organizer issues them. / The organizer has not announced certificates.}
  - *Who do I contact?* Write to {organizer contact}.
- **Footer line:** Event page powered by Avoeline.

Hide any section that has no content. Use `Event ended` banner after the event; do not remove the page.

---

## 6. Use case: Hackathons and CTFs — `/use-cases/hackathons`

**Title:** Hackathon and CTF Management Software — Avoeline
**Meta description:** Run teams, phases, tasks, CTF flags, judges and live scoreboards, with registration, check-in and certificates, in one workspace.
**H1: Run a hackathon or CTF without stitching tools together.**

**Definition:** Avoeline manages a whole hackathon in one workspace. You take registrations and teams, set up phases and timed tasks, run CTF challenges, invite judges and show a live scoreboard for each competition. Check-in and certificates are in the same system.

[Start free] [Compare plans]

### H2: The usual setup, and why it breaks
Most hackathons run on a Google Form for sign-ups, a chat group for questions, a spreadsheet for teams, a separate CTF tool for challenges and a mail merge for certificates. Teams change, details drift between lists, and on the day nobody knows which list is right.

### H2: What you can run in Avoeline
- **Several competitions in one event.** Each has its own fee, team size, rules, prizes and registration close date, so a CTF, a build challenge and a design sprint can run side by side.
- **Teams.** Participants register as a team or join with a code. Leads manage their team.
- **Phases and tasks.** Open and close phases on a timeline. Give each task its own window. Teams submit files or links.
- **CTF challenges.** Flags are stored as hashes. Add hints with a points cost.
- **Judges.** Invite judges by private link and review submissions.
- **Scoreboard.** A live scoreboard per competition shows team, points and progress.
- **Monitoring.** Tab-close monitoring warns about suspicious behaviour. It does not lock the browser.
- **After the event.** Check people in with QR codes and issue certificates that anyone can verify.

### H2: Before and after
| Task | Without Avoeline | With Avoeline |
|---|---|---|
| Registration | Google Form + spreadsheet | One form with tickets and team details |
| Payments | Screenshots in a chat | Payment proof beside each signup, approved in a queue |
| Teams | Spreadsheet tabs | Teams and join codes in the event |
| Challenges | Separate CTF tool | Phases, tasks and flags in the same event |
| Scoring | Manual tally | Live scoreboard per competition |
| Certificates | Mail merge | Bulk issue with online verification |

### H2: What is not included yet
Avoeline does not provide per-team challenge servers, dynamic scoring or Docker sandboxing. It suits university and community hackathons and CTFs. If you need those, run that part in a specialist tool and keep the rest in Avoeline.

### H2: How to start
1. Create an account and an event. Mark it as a hackathon.
2. Add your competitions with fees, team size and rules.
3. Add phases, tasks and CTF challenges.
4. Invite judges and publish the event page.
5. Open registration and share the link.

### H2: Frequently asked questions
**Can I run a CTF on Avoeline?** Yes. You can create flag challenges, hints, phases and a live scoreboard. Avoeline does not provide per-team challenge instances.
**Are hackathon tools in the free plan?** They are included in Pro and above. Free covers registration, check-in and the event page.
**Can I run a conference and a hackathon at the same event?** Yes. Hackathon tabs appear when you mark the event as a hackathon.
**Can teams submit links and files?** Yes. Each task can ask for a link, a file or both.
**How are judges added?** You send a private invite link. They do not need to be on your team.
**Does Avoeline stop people cheating?** It monitors tab-close events and warns. It is not a lockdown; plan your rules and supervision accordingly.

Links: Features · Plans · Certificates and verification · Guides: How to run a hackathon at your university, How to set up a CTF for beginners.

---

## 7. Use case: University societies — `/use-cases/university-societies`

**Title:** Event Software for University Societies — Avoeline
**Meta description:** Departments and clubs in one tree: staff roles, QR check-in, certificates and exportable records for society events.
**H1: Event software built for university societies.**

**Definition:** Avoeline lets a university keep departments and clubs in one structure, with staff roles for each event and records the society can export when a council or patron asks for them.

[Get started free] [Talk to the campus team]

### H2: How campus events actually run
A society president runs several events each semester, usually with a new team each year. Forms, payments and door lists end up in chats and spreadsheets that leave with the old team. Avoeline keeps the records in one workspace.

### H2: What societies use it for
- **Department and club hierarchy.** A department sees its clubs. Each club runs its own events.
- **Registration with campus fields.** Add roll number, department, semester or any question you need.
- **Approvals and payment review.** Check bank-transfer proof beside each signup before confirming.
- **QR check-in.** Scan tickets at the door and see arrivals live.
- **Certificates.** Issue certificates with online verification so students can prove participation.
- **Teams and roles.** Give each officer exact permissions. Access can expire when a tenure ends.
- **Records.** Registrations, payment decisions and check-ins are recorded and exportable.
- **Sponsors.** Show sponsor tiers and logos on the event page.

### H2: Free to start
The Free plan covers a workshop or a small event end to end. Move to Pro when you want certificates or run a hackathon. Campus plans cover many societies under one department. [See plans]

### H2: Getting started
1. Create an account and your first event.
2. Add your team and set roles.
3. Publish the event and share the link.
4. Review payments, check people in, issue certificates.
5. Talk to us when several societies want to join under one department.

### H2: Frequently asked questions
**Do students need an account to register?** No. They fill in the form and can create an account later.
**Can a department see all its clubs' events?** Yes, with a Campus plan.
**How do students pay?** By bank transfer. They upload proof and the society approves it.
**Who owns the registration data?** The society, as organizer. Avoeline processes it for you and does not sell it.
**Can we export records for the university?** Yes. Registrations and other records can be exported.
**What happens when officers change?** Access grants can expire, so a new team is set up without sharing a password.

---

## 8. Use case: Conferences and workshops — `/use-cases/conferences`

**Title:** Conference Registration and Check-in Software — Avoeline
**Meta description:** Ticket tiers, promo codes, payment proof review, QR check-in, sponsors and certificates for conferences and workshops.
**H1: Run a conference from first ticket to last certificate.**

**Definition:** Avoeline handles ticket tiers, promo codes, payment-proof review, QR check-in, agenda, speakers, sponsors and certificates for conferences and workshops, in one workspace.

[Get started free] [See plans]

### H2: Tickets and offers
Create free or paid tickets, add tiers with their own dates and prices, and set seat limits that the server enforces. Promo codes and offers apply one per registration, so discounts never stack by accident. Offers can be public or private and limited to an email domain.

### H2: Payments you can trust
Attendees upload bank-transfer proof. You review it next to their signup and confirm. Each decision is recorded.

### H2: Agenda, speakers and sponsors
Build a day-by-day agenda with halls and times. Add speakers with photos. Show sponsors by tier on the public event page.

### H2: Check-in
Every confirmed attendee gets a QR code and a short AVO code. Scan at the door and watch arrivals update live.

### H2: After the event
Issue certificates in bulk and email them. Attendees and employers can verify each certificate online. Use analytics to review registrations, check-in rate and revenue actually paid.

### H2: Frequently asked questions
**Can I sell paid tickets?** Yes, with bank-transfer payment and proof review. Online card payments are not available yet.
**Can I offer early-bird pricing?** Yes. Add tiers with start and end dates.
**Can I limit who registers?** Yes. Choose public, private, invite-only or hybrid, and use guest lists, invite links or access codes.
**Can sponsors appear on the event page?** Yes, grouped by tier with logos and links.
**How many people can I check in?** There is no fixed attendee cap on the Free plan for free registrations; plan limits apply to emails. {Confirm before publishing.}

---

## 9. Feature page: QR check-in and tickets — `/features/qr-check-in`

**Title:** QR Code Event Check-in Software — Avoeline
**Meta description:** Give every attendee a QR ticket and scan arrivals at the door. See check-ins live. Works with paid and free events.
**H1: QR check-in that keeps your door list honest.**

**Definition:** Avoeline issues each confirmed attendee a signed QR ticket and a short AVO code. Staff scan the QR at the door and the attendee is marked as arrived, so the same ticket cannot be used twice.

### H2: How it works
1. The attendee registers, and for paid events uploads payment proof.
2. You confirm the registration.
3. The attendee receives a ticket with a QR code by email.
4. At the door, scan the QR or type the AVO code.
5. The arrival appears on your dashboard.

### H2: What you get
- Signed QR tickets and short codes for manual entry.
- Check-in marks the arrival once, so a second scan shows the ticket as used.
- Live counts for registrations, seats and check-ins.
- Group registrations with the team lead receiving all member tickets *(only if shipped; confirm before publishing)*.

### H2: Plan for connectivity
Bring a printed or exported attendee list as a backup and decide a manual check-in procedure before the day. Multi-device check-in with checkpoints (Ushers) is coming soon.

### H2: Frequently asked questions
**Do attendees need an app?** No. They show the QR from their email or phone.
**Can I check in with a short code?** Yes, type the AVO code.
**What if the internet drops?** Keep an exported attendee list as backup. Offline scanning is not available.
**Is QR check-in in the free plan?** Yes.

---

## 10. Feature page: Certificates and verification — `/features/certificates`

**Title:** Verifiable Online Certificates for Events — Avoeline
**Meta description:** Design certificates, issue them in bulk and let anyone verify them by code. Built for workshops, hackathons and conferences.
**H1: Certificates that anyone can verify.**

**Definition:** Avoeline's certificate module lets organizers design a certificate template, issue it to attendees in bulk and email it. Each certificate has a unique code that anyone can check on avoeline.aroxes.com/verify.

### H2: Why verification matters
A PDF can be copied or edited. A code checked against the organizer's record shows who earned the certificate, for which event and when. Employers and universities can confirm it in seconds.

### H2: How to issue certificates
1. Design a template with your logo, colors and text.
2. Choose who receives one: all checked-in attendees, competition winners or a custom list.
3. Issue in bulk and email them.
4. Attendees download their PDF or share the verification link.

### H2: What is on the certificate record
Recipient name, event, issue date and unique code. Revoked certificates show as revoked on the verification page. PDFs are generated when needed.

### H2: Certificates are a Pro feature
Certificates are included in Pro and above. [See plans]

### H2: Frequently asked questions
**How do I verify a certificate?** Go to the verification page, enter the code printed on the certificate and press Verify.
**Can a certificate be revoked?** Yes. A revoked certificate shows as revoked on the verification page.
**Can I design my own template?** Yes, with the certificate designer.
**What does an employer see?** The holder's name, the event and the issue date.

---

## 11. Verify a certificate — `/verify`

**Title:** Verify a Certificate — Avoeline
**Meta description:** Check that an Avoeline certificate is genuine. Enter the code printed on the certificate.
**H1: Verify a certificate**
**Body:** Enter the code printed on the certificate, for example AVO-K7Q4M2, or open the verification link from the certificate. If the certificate is genuine you will see the holder's name, the event and the issue date.
**Form:** one field, button **Verify**.
**Results:** Valid — "This certificate is genuine." with details · Not found — "We could not find that code. Check it and try again." · Revoked — "This certificate was revoked by the organizer."
**Below:** How verification works (two sentences) · For organizers: [Issue certificates with Avoeline →].

---

## 12. Vendors — `/vendors`

**Title:** List Your Event Services on Avoeline — Vendor Marketplace
**Meta description:** Get quote requests from event organizers. List services, send itemized quotes and manage bookings on Avoeline.
**H1: Get booked by event organizers.**

**Definition:** The Avoeline vendor marketplace connects event organizers with caterers, decorators, AV teams and other suppliers. Vendors list services, answer quote requests with itemized offers and manage bookings.

[List your services]

### H2: What vendors get
- A public profile with services, packages and portfolio images and videos.
- Quote requests with clear scopes.
- Itemized quotes with tax, discount and terms, plus reusable templates.
- Counter-offers until both sides agree.
- A booking record for each confirmed job.

### H2: How it works
1. Create a vendor account and list services.
2. Organizers search by category and request quotes.
3. Reply with an itemized offer. Negotiate if needed.
4. Confirm the booking and deliver.
5. The organizer leaves a review after the event.

### H2: Frequently asked questions
**Is it free for vendors?** {Confirm vendor pricing and state it here.}
**How do organizers find me?** By category in the marketplace.
**Can I reuse quotes?** Yes, with quotation templates.
**Are payments handled by Avoeline?** No. Vendors and organizers agree payment terms directly.
**Coming soon:** Event Marketing and Vendor Analytics.

---

## 13. About — `/about`

**Title:** About Avoeline — Built in Lahore by Aroxes
**Meta description:** Avoeline is built by Aroxes in Lahore for the people who run events. See what we build and how we handle your data.
**H1: Built for the people who actually run events.**

**Intro (quotable):** Avoeline is event management software built in Lahore by Aroxes. It is made for university societies, tech communities and competition organizers who run events with forms, chat groups, bank-transfer screenshots and spreadsheets, and want one place for all of it.

[Get started free] [Browse events]

### H2: The problem
Running one event can mean juggling a form for sign-ups, WhatsApp for questions, screenshots for payments, a printed list at the door and a mail merge for certificates. When something changes, every list is out of date. The people doing this work are usually volunteers.

### H2: What Avoeline does about it
- **One record per attendee** from registration to certificate.
- **Payment proof review** beside each signup, so you confirm with the evidence in front of you.
- **QR check-in** that updates the arrivals list as people walk in.
- **Certificates** that anyone can verify online with a code.
- **A clear record** of registrations, payment decisions and check-ins that you can export.
- **One workspace for competitions**, so a hackathon and its conference live together.

### H2: How we handle your data
You run the event, so the attendee data is yours. The organizer is the data controller; Avoeline is the processor. We do not sell attendee lists, and platform marketing is opt-in. When you connect Google, we use it only for the features you turn on and never for advertising or AI training. [Read the privacy policy]

### H2: Part of Aroxes
Avoeline is built by Aroxes, a product company based in Lahore. {Optional: Distroline, our sister product for logistics and merchandise, is in development.}

### H2: Who is behind it
Avoeline is led by Sheharyar Rana, Founder and CEO of Aroxes, who has organized large university events and government events in Punjab. *(Edit to what you want public.)*

### H2: Where we are
Lahore, Pakistan. Write to info@aroxes.com.

### Closing banner
**H2: Ready to run your next event on Avoeline?** [Get started free] [Contact us]

---

## 14. Partners — `/partners`

**Title:** Partner with Avoeline — Campuses, Vendors, Sponsors
**Meta description:** Apply as a campus chapter, vendor or sponsor. Applications are reviewed by the Avoeline team.
**H1: Partner with Avoeline.**
**Sub:** We work with campus societies, vendors and sponsors who serve events in Pakistan. Applications are reviewed by the Avoeline team, and we reply within two working days. *(Keep only if true.)*

### H2: Two ways to partner
**Campus societies and universities.** Bring your chapters, departments and officers onto one workspace with shared records and approvals. You get a department and club hierarchy, staff roles, sponsor records per event and exportable reports. [Register a campus chapter]

**Vendors and service providers.** List your services, answer quote requests with itemized offers and manage bookings. You get a service catalog, quote templates, counter-offers and a portfolio on your public profile. [List your services]

### H2: What partners get
- Vendor profiles that organizers can find by category.
- Quote requests with clear scopes and itemized replies.
- Sponsor and partner records on event pages, with tiers and logos.
- Certificates and event pages that can carry partner branding when the organizer enables it.

### H2: Sponsors
Sponsor tiers and logos appear on the event page. Sponsor invoicing is coming soon.

### H2: Apply to partner
Form: Name · Organization · Partner type (campus chapter, vendor, sponsor) · City · Website or social link · Message. Applications go to info@aroxes.com. Expected reply: two working days.

### H2: Frequently asked questions
**Who can partner with Avoeline?** Universities, campus societies, vendors and sponsors who work with events in Pakistan.
**Does Avoeline hold payments for vendors or sponsors?** No. Payment terms are agreed directly between the parties.
**How long does review take?** About two working days.

---

## 15. Contact — `/contact`

**Title:** Contact Avoeline — Sales, Campus and Support
**Meta description:** Talk to the Avoeline team about campus plans, enterprise invoicing, vendor listings or event-day support.
**H1: Get in touch with the Avoeline team.**
**Sub:** Ask about campus plans, enterprise invoicing, vendor listings or help with your event.

- **Campus and university partnerships.** Societies, departments and multi-chapter rollouts. campus@aroxes.com
- **Enterprise and invoicing.** Custom plans, purchase orders and multi-society billing. enterprise@aroxes.com
- **General support.** Product questions, account help and event-day questions. info@aroxes.com

**Response time:** We reply within one working day, Monday to Saturday.

### H2: Send us a message
Fields: Name · Email · Phone (optional) · Topic (Campus, Enterprise, Vendor, Support, Other) · Organization · Event date (optional) · Message.
Consent line: We use your details only to answer your enquiry.

### H2: Where to find us
Aroxes, Lahore, Pakistan. Email info@aroxes.com.

### H2: Frequently asked questions
**How do I get a quote for a campus plan?** Choose "Campus" in the form and tell us about your departments, clubs and expected events.
**Can you help set up my first event?** Yes. Email us and we will point you to the right setup steps.
**I have an event today and need help.** Email info@aroxes.com with the subject "EVENT DAY" and your event link.

---

## Page map and internal links

| From | Link to |
|---|---|
| Home | Features, Plans, Events, three use cases, Verify, Privacy |
| Features | Plans, QR check-in, Certificates, Hackathons, Vendors |
| Plans | Features, Contact (campus), Partners |
| Use cases | Features (matching module), Plans, relevant guides |
| Event pages | /events, organizer, Plans (footer: "Run your own event") |
| Guides | Matching feature or use case page, Plans |
| Footer (all pages) | Product, Use cases, Company, Legal (see doc 27 section 3.11) |
