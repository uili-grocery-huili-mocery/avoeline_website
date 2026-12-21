# Organizer QA (20 Dec 2026) — fix status

Source: "Avoeline organizer QA report: Conference and Hackathon" (Lahore AI & Cloud Summit 2027,
CodeStorm Hackathon 2027). Regression test: `e2e/qa-organizer-fixes.spec.ts` (chromium-auth).

## Root causes worth knowing

| Cause | Items it explains |
|---|---|
| Events created by the wizard stored the timezone as a label ("Pakistan Standard Time (PKT, UTC+5)"). `Intl` throws on it, so every save that converted a time crashed. `resolveIanaTimeZone` in `src/lib/datetime.ts` now maps labels to IANA zones everywhere; the wizard stores `Asia/Karachi`. | H-01, H-02 |
| `Modal` re-ran its open effect whenever `onClose` changed (callers pass inline arrows), stealing focus on every keystroke. | C-06 and every modal |
| Close-on-success effects depended on `onClose`, so the old success result closed the modal as soon as it reopened. | C-01 |
| `SubmitButton` outside its form (`form="id"`) never saw the pending state. New `pending` prop. | C-02, bulk email double send, expenses, vendors |
| The base ticket price (`PriceOfTicket`) was never stored; only tiers were. Now `pricing.basePrice` + a General tier next to Early Bird. | C-13, C-14, C-19 |
| Registration open/close dates were stored as date-only values = midnight UTC, i.e. closing about a day early. | C-11, H-10 (a day early) |
| react-konva shapes are strings; `next/dynamic` and `React.lazy` reject strings, so the certificate editor crashed on load. | Certificate editor |

## Status

| Item | Status |
|---|---|
| C-01 Agenda Add item dead | Fixed |
| C-02 Agenda double submit | Fixed (button disables) |
| C-03 Date outside event | Fixed (server rejects) |
| C-04 Overlap | Fixed (same location or speaker at the same time is rejected) |
| C-05 Add speaker modal off-screen | Fixed (normal page) |
| C-06 Sponsor name focus | Fixed |
| C-07 Sponsor Save | Fixed |
| C-08 Contact label | Fixed ("Contact person") |
| C-09 Certificate autosave loop | Fixed (saves only when changed) |
| C-10 Color picker two clicks | Not reproduced in code review; retest |
| C-11 Registration times | Fixed (date + time, event timezone) |
| C-12 Edit event fields | Location and registration window added; tiers/promos stay on the Tickets tab (linked); category/tags not editable yet |
| C-13 Wrong price | Fixed (base price shown; Edit changes only General) |
| C-14 Cut price | Fixed (struck base + Early Bird price and end date) |
| C-15 Back after publish | Fixed (replace navigation) |
| C-16 One discount | Not tested (needs a guest registration) |
| C-17 Admin preview banner | Fixed (accurate owner notice) |
| C-18 Date formats | Fixed for tier dates, promo expiry, sponsor received-on, registration window, phases, competition close (DD/MM/YYYY field) |
| C-19 Tier default 0 / contradictory help | Fixed |
| C-20 Speaker edit/delete | Fixed |
| C-21 Speaker phone | Fixed (browser + server) |
| C-22 Speaker card text | Fixed |
| C-23 Speaker agenda block | Removed (sessions link from the agenda) |
| C-24 Sponsor preview | Fixed (logo + tier; logo no longer doubled) |
| C-25 Upload on choose | By design (open) |
| C-26 Overview labels | Fixed (Access, Format, approval wording, Template ID and Platform removed) |
| C-27 Directions note, promo tier/domain scope, speaker picker | Open |
| C-28 Virtual/Hybrid, duration | Fixed (removed per rule 9; duration needs an end date) |
| C-29 Duplicate record / analytics | Analytics now uses the same lifecycle as My Events; the duplicate is old test data |
| C-30 Messages in URL | Fixed (cleared after showing) |
| H-01 Phase save crash | Fixed (and phase times now shown in the event timezone) |
| H-02 Competition close | Fixed |
| H-03 CTF-only applies to all | Fixed (writes per CTF competition; resolver ignores event-wide CTF rows for non-CTF) |
| H-04 Browser lockdown | Not a bug (monitoring only, as labelled) |
| H-05 Inactive toggles | Labelled as such; open |
| H-06 Wizard competitions step thin | Open |
| H-07 Hackathon registration step | Fixed (summary uses competition fees; Max tickets hidden) |
| H-08 Edit competition image | Fixed (current image shown) |
| H-09 Size hint | Fixed |
| H-10 Public competitions | "a day early" fixed via C-11; other content items open |
| H-11 Per-hint cost | Open (design) |
| H-12 Phase filter | Fixed (competition name shown) |
| M-01 Forms | Fixed (title and question text required; file types hidden on library forms) |
| M-03 / M-04 loading text | Open (retest on live) |

## Production data follow-ups

- Events created before this fix keep the timezone label in the database; the code reads it correctly now.
- Lahore AI & Cloud Summit has no stored base price (it was never saved). Open Edit event, set Regular ticket price to 5,000 and save: this adds a General ticket next to Early Bird.
- Registration close dates already stored as midnight UTC still close at 5:00 AM Pakistan time on that day. Re-save them in Edit event, or apply a one-off data fix.
