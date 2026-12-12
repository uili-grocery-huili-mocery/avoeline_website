# Cobalt redesign — every page on the "Avoeline Cobalt Event" design

Owner request (2026-12-09): implement the design canvas "Avoeline Cobalt: Pages"
(claude.ai design artifact, 35 artboards) across the product, adapted to our schema and
logic rather than copied literally; public website rebuilt with CMS-managed content that
lists every module and plan; SaaS admin manages the website, plans, approvals and
module-wise tenant access.

Rules that stay: tokens only (`DESIGN.md` → `npm run theme:apply`), shared UI kit only,
no invented stats or claims (CLAUDE.md rule 11: unbuilt = "coming soon"), plan gating via
`hasModuleAccess()`, small reviewable phases, owner says "commit".

## Design system (from the canvas's `tokens.json`)

- Colour: Royal Cobalt `#2563eb` primary, soft-ice canvas `#f6f8fc`, paper `#fff`, deep cobalt
  spotlight `#00174b`, dark ink panel `#0f172a`; full dark theme (`#0b1120` / `#131c31`).
- Type: Bricolage Grotesque display (600), Inter text, JetBrains Mono codes. Scale:
  display 48/56, headline 36/44, 24/32, 20/28; body 18/28, 16/24, 14/20; labels 14/20, 12/16
  (sentence case, 0.02em).
- Shape: controls 8px, menus 12px, cards 16px, hero panels 24px, chips pill.
- Depth: tonal layers + 1px hairlines; one overlay shadow for modals/menus only.
- Sidebar: light paper rail, hairline edge, soft-blue active item with cobalt text.
- Status pills: semibold 12px with icon/dot; chips: primary-soft fill, primary-line border.

## Phases

| Phase | Scope | Status |
| --- | --- | --- |
| V1 | Design system: `DESIGN.md` + theme tokens (light/dark), one display font, type scale, UI kit (Button, fields, labels, tables, Card, Badge, StatusBadge, MetricTile, PageHeader, Eyebrow, tabs, Modal/ConfirmDialog, DashboardNav light rail) | in progress |
| V2 | Public website: header/footer, Home, Features (every module from the `modules` registry with its details + status), Plans (live `subscription_plans` + module × plan matrix), Partners, About, Contact, Sign-in, Events portal; all copy CMS blocks with seeded defaults | done |
| V3 | Organizer workspace pages (dashboard, my events, teams, access, recruitment, forms, vendor quotes, connections, profile) | in review |
| V4 | Event workspace tabs (overview … settings, 18 tabs) | in review |
| V5 | SaaS admin: CMS for new pages/blocks, per-module public content, plan manager with module matrix, one approvals + tenant-access queue | in review |

## Notes

- The canvas is a reference, not a spec: data, counts and copy come from our database and
  CMS; anything not built is labelled "coming soon".
- `docs/architecture/theme.md` describes the pipeline; `DESIGN.md` is the theme's source.
