# Module architecture standard

Decided 2026-12-07. Every capability of Avoeline is a **module** with its own folder, its own
tables and a small public API. Modules never reach into each other's internals or UI; when they
are related, the relation is a **backend table**, not a component of one module rendered inside
another.

## 1. Layout of a module

```
src/features/<module>/
  module.ts      manifest (data only): label, kind, plan gates, family, tables it owns
  index.ts       public: types + plain isomorphic logic — safe from server and client
  server.ts      public: server-only services ("server-only"); also server components
  actions.ts     public: server actions ("use server") — safe to import from client components
  ui.ts          public: components other modules / app pages may render
  server/ …      private (or *.service.ts / actions/ while being migrated)
  components/ …  private UI
  logic/ …       private pure functions (+ __tests__)
```

- `module.ts` types: `src/lib/moduleManifest.ts`. The catalog of all modules (kind, gates, owned
  tables) is `scripts/modules/module-catalog.mjs`; `npm run modules:generate` writes the
  manifests and refreshes generated public files (files without the GENERATED marker are
  hand-curated and never overwritten).
- **product** modules are gated capabilities (`gates` = plan module keys checked with
  `hasModuleAccess`). **platform** modules are shared infrastructure (auth, permissions,
  connections, files, email…). Product modules may use platform modules; platform modules must
  not depend on product modules (Phase C target).
- A **family** groups product modules sold as one plan module (e.g. ticketing, custom forms and
  group registration belong to `registration`).

## 2. Import rules (checked in CI)

1. Outside `src/features/<m>/`, import `<m>` only through
   `@/src/features/<m>` (index) `|server|actions|ui|module`.
2. Never import another module's `components/`, `*.service`, `actions/` or logic files directly.
3. Shared building blocks live outside modules: `src/lib` (helpers, `safeAction`, logger…),
   `src/shared_components` (UI kit, chrome), `src/styles/theme.tokens.json` (all colours, generates `theme.css`).
4. `app/` pages are composition roots: they may import several modules' public APIs and place
   them side by side; a module's component never imports another module's component.

`npm run check:modules` (also part of `npm run test:unit`, so CI) enforces rule 1–2. It runs
against `scripts/modules/boundary-baseline.json`: known violations are listed there and only
**new** ones fail. Each Phase C clean-up lowers the baseline (`--update`); at zero CI switches to
`--strict`.

Two more checks run with it (Phase C), because module barrels change how code is bundled:

- **Client graph** (`scripts/modules/check-client-graph.mjs`): follows every value import from a
  `'use client'` file — through barrels — and fails if it reaches `server-only`,
  `@/data/supabase` or `next/headers`. This is what `next build` would reject, checked
  statically. The generator classifies files by what they reach transitively, so `index.ts`
  only ever re-exports browser-safe code.
- **Cycle hazards** (`scripts/modules/check-cycle-hazards.mjs`): barrels join modules with
  two-way dependencies into import cycles. A cycle is safe while imported bindings are only
  used inside functions; this fails on any binding used at load time inside a cycle
  (top-level `const x = imported(...)`, `class A extends Imported`, …), which would be
  `undefined` / a TDZ error at runtime.

Tools: `npm run modules:fix-imports` rewrites deep imports to the public files (never points
client code at `server.ts`, and leaves a client import deep when the barrel would add files to
the browser bundle). Public files keep every export they have (exports only accumulate) plus a
hand-written tail after `// ── curated`.

## 3. Relations between modules live in tables

- A module **owns** the tables it writes (manifest `owns`). Other modules read them only through
  the owner's `server.ts`.
- When two modules are related, the relation is a **link table owned by the module that creates
  the relation**, with real foreign keys / ids — e.g. hackathon membership is
  `hackathon_team_members (team_id, registration_id, role)` owned by `hackathon`, not keys inside
  `registrations.extra` or an id array on the team.
- Never write another module's JSON (`extra`) to store your own state. Existing cases are listed
  in §5 and move to link tables in Phase D (additive migration + backfill; the old JSON/array is
  dropped later in a separately approved migration).
- Turning a module on/off for an event is the `event_modules` row; installs are `tenant_modules`.
  These are the only places "is module X on" is stored.

## 4. The shell composes modules from manifests (Phase B ✅)

The event console tabs, the event Overview's module cards and the organizer sidebar are built
from manifests, not hard-coded lists. Adding or removing a module does not touch the shell.

| Manifest field | Shows up as | Built by |
| --- | --- | --- |
| `eventTabs` | tab in the event console (label, path, order; `when`: registrations / hackathon; `gated`: hidden when no gate is at least read-only) | `buildEventTabs` |
| `overviewCards` | card on the event Overview (`slot` full / side, order, `ownerOnly`) | `buildOverviewCards` + `src/app/_shell/overviewCards.tsx` |
| `organizerNav` | organizer sidebar item (`gated`: needs full access; `hideInPreview`) | `buildOrganizerNav` |

All three builders are pure functions in `src/lib/moduleShell.ts`.

- Declare entries in `scripts/modules/module-catalog.mjs`, then run `npm run modules:generate`. It
  rewrites the manifests and `src/app/_shell/moduleRegistry.generated.ts` (every manifest + the
  `OverviewCardKey` union).
- **Adding a tab:** add an `eventTabs` entry and a `TAB_PERMISSION` key (staff grants); the test
  `src/lib/__tests__/moduleShell.test.ts` fails if the key is missing.
- **Adding an Overview card:** write a server component in the module that loads its own data
  (props `{ eventId, organizerId }`), name it in the catalog entry's `component` field (the
  generator exports it through the module's `server.ts`), and map the key in
  `src/app/_shell/overviewCards.tsx` — typecheck fails until it is mapped.
- Shared look: `DetailCard` / `InfoRow` in `src/shared_components/ui/DetailCard.tsx`.
- **Plan gates on the server (Phase E):** a tab marked `gated` is also enforced server-side —
  the generator writes `src/lib/eventTabGates.generated.ts`, which `assertEventActor` /
  `assertEventViewer` (events/ownership.ts) read for every page and action that passes the tab.
  Owner-only code without a tab calls `eventPassesModuleGate(event, tab)` itself.
- **Public API files** keep a hand-written tail after `// ── curated` on every regeneration,
  for exports nothing imports through a deep path yet.

## 4b. Coming-soon modules (Phase E ✅)

`COMING_SOON_MODULE_KEYS` in `src/features/permissions/moduleKeys.ts` lists modules that are
sold on paper but not built: Ushers, AI Designer, Sponsor Invoicing, Website Builder, API
Access, vendor Event Marketing, vendor Analytics. Wherever modules are offered they read this
list: the Modules page (status "Coming soon", cannot be bought, even if a plan includes it),
the public plans comparison ("Coming soon" badge, "Soon" instead of a tick, left out of plan
cards), plan lists in the admin plan editor / profile / department screens ("(coming soon)"),
event-type recommendations (never recommended) and sidebars (no item). Their old pages show
`ComingSoonModulePanel`. Remove a key when the module ships.

## 5. Known exceptions being removed

| Where | Today | Target |
| --- | --- | --- |
| Hackathon membership | `hackathon_teams.member_registration_ids` / `extra.members` still written; `registrations.extra.hackathonTeamId/TrackId/Role` still written and read by the registration model | `hackathon_team_members` link table — **Phase D ✅** backfilled, trigger-synced, read for "which teams is X on" and rosters. D2: writers switch to the table, registration model reads role from it, old array/JSON dropped (approval) |
| Staff assignment members | `event_staff_assignments.member_ids` still written | `event_staff_assignment_members` — **Phase D ✅** backfilled, trigger-synced, all reads (teams module; events + mobile API now ask the teams module). D2: writer → table, drop array |
| Registration groups | `registrations.group_id` still written; `extra.groupRole` still read by the registration model | `registration_group_members` — **Phase D ✅** backfilled, trigger-synced (role from `lead_registration_id`), member lists read from it (events stats ask the groups module). D2: writer → table, drop `extra.groupRole` |
| Legacy services | `src/services/{event,registeration,user,certificate*,notification*}.service.ts` | move into their modules' `server/` — Phase C |

## 6. Phases

| Phase | Work |
| --- | --- |
| A ✅ | This standard; manifests + generated public API for all 41 folders; boundary checker with baseline in CI |
| B ✅ | Manifest-driven event tabs, Overview module cards, organizer sidebar |
| C ✅ (1,483 → 44) | Deep imports rewritten to public files; client-graph + cycle-hazard checks in CI; `actions.ts` public file; legacy certificate facades removed |
| C2 | The last 44: client components using another module's components/logic (barrel would grow the browser bundle). Needs `"sideEffects"` in package.json verified by a local `next build` (after the Docker stack); then `--strict`. Also: move `src/services/{event,registeration,user}` into their modules |
| D ✅ | Link tables for the three relations (§5): additive migration `20261209120000_link_tables.sql`, backfill, triggers keep them in step with every current write path, relation reads moved to the tables (fallback to old fields until the migration is applied). Verified on PGlite: `supabase/tests/link_tables.pglite.mjs` |
| D2 | Writers use the link tables directly; registration model reads hackathon/group role from them; then a separately approved migration drops `member_registration_ids`, `member_ids`, `extra.hackathon*` / `extra.groupRole` and the sync triggers |
| E ✅ | Unbuilt modules marked "Coming soon" (§4b); plan gates for Invites & Access, Sponsors, AI Planner |
| U ✅ | One UI kit + one theme source — `docs/architecture/theme.md` |
