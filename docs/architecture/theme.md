# Theme and UI kit

Decided 2026-12-08 (Phase U). One file holds every colour of the product (dashboards and
marketing/public pages, light and dark). One folder holds every shared component.

## 1. Where colours live

| File | Role |
| --- | --- |
| `src/styles/theme.tokens.json` | **The source.** Palettes + product tokens + marketing tokens, light and dark, + contrast rules |
| `src/styles/theme.css` | **Generated** from the token file — never edit by hand |
| `src/app/globals.css` | Tailwind `@theme` names the tokens for utilities (`bg-paper`, `text-ink`, `bg-primary`…); fonts, focus, surfaces. No colour values |

Token file layout:

- `palette.brand` — the brand ramp (primary, hover, soft, accents, mint surfaces).
- `palette.tint` — neutrals tinted towards the brand (canvas, lines, ink, dark-mode surfaces).
- `product.light` / `product.dark` — the tokens components use (`paper`, `canvas`, `ink`,
  `primary`, `accent`, `success`/`warning`/`danger`, `rail-*`, `series-*`…). Dark inherits
  anything it does not set.
- `marketing.light` / `marketing.dark` — the `--mkt-*` tokens for `.marketing-shell` /
  `.public-shell`.
- `contrast` — pairs that must stay readable (`min` WCAG ratio), checked in light and dark.

Values are a colour, any CSS value, or a reference: `{brand.900}` (palette),
`{brand.900 / 0.18}` (palette colour with alpha), `{canvas}` (another token, same mode).

## 2. Changing the theme

```bash
npm run theme:apply -- DESIGN.md          # a design doc (see below)
npm run theme:apply -- "#1d4ed8"          # just a new brand colour
npm run theme:apply -- DESIGN.md --dry    # preview, write nothing
npm run theme:report                      # every contrast pair with its ratio
npm run theme:build                       # after editing theme.tokens.json by hand
```

`apply` with a brand colour:

1. makes it the light-mode `primary` exactly;
2. moves the rest of the brand palette and the tinted neutrals onto its hue — lightness is
   kept (so contrast stays close), small hue offsets are kept (±10°), saturation follows the
   new colour without turning mid-tones neon;
3. applies any tokens the design names explicitly;
4. rewrites the token file and `theme.css`, then checks contrast and lists any pair below its
   minimum (CI fails until fixed).

Re-applying the current brand colour changes nothing.

### DESIGN.md format

Any markdown works; the script reads lines with a name and a hex colour — lists, tables or
`name: value`. `dark` in front targets dark mode. Unknown names are reported and ignored.

```markdown
# Brand

- **Primary**: `#1d4ed8`          ← brand colour (re-hues the palettes)

| Token        | Value   |
| ------------ | ------- |
| Canvas       | #f8fafc |
| Dark canvas  | #0b1020 |
| Danger       | #b42318 |
| mkt-btn      | #1e40af |
| brand.50     | #eff6ff |  ← palette steps can be set directly too
```

Token names are the keys of `product.*` / `marketing.*` in the token file (`paper`, `canvas`,
`ink`, `ink-soft`, `primary`, `primary-hover`, `accent`, `success`, `warning`, `danger`,
`rail-bg`, `mkt-canvas`, `mkt-btn`…).

Fonts are not part of the token file yet: they are set with `next/font` in `src/app/layout.tsx`
(`--font-body`, `--font-heading`, `--font-mkt-heading`).

## 3. Checks (in `npm run test:unit` / CI)

- `theme:check` — `theme.css` matches the token file and every contrast pair passes.
- `check:hard-colors` — no chromatic Tailwind classes (`bg-red-500`…) in components.
- `check:ui-kit` — see below.

## 4. UI kit — `src/shared_components/ui`

There is one kit (the former `src/components/ui` form kit was merged in). Pages compose:

```
PageShell → PageHeader → Card / DetailCard / MetricTile / DataTable … → Heading / Eyebrow / Muted
```

| Component | Use for |
| --- | --- |
| `PageShell` | Page padding + optional max width (`width="7xl"`…) |
| `PageHeader` | Page title, description, actions, eyebrow |
| `Card`, `CardBody` (+ `CardHeader`, `CardTitle`, `CardContent`, `CardFooter`) | Every boxed section; `tone` flat / raised / panel |
| `DetailCard`, `InfoRow` | Icon-titled detail card, label-over-value rows |
| `Heading` | Display headings (`level`, `size`, `tone="marketing"`) |
| `Eyebrow`, `Muted` | Small uppercase labels; secondary text |
| `Button`, `Input`, `Select`, `Badge`, `Modal` | Form controls |
| `StatusBadge`, `MetricTile`, `EmptyState`, `DataTable`, `FilterTabs`, `SearchField`, `ConfirmDialog`, `Breadcrumbs`, `Skeleton`, `Toast`… | As named |
| `DashboardNav` (`src/shared_components/`) | The left sidebar for every dashboard (organizer, vendor, department, club, admin); items come from module manifests (docs/architecture/modules.md §4) |

`check:ui-kit` counts hand-written copies of kit patterns outside the kit — card boxes
(`rounded-xl border border-line bg-paper`), display headings (`<h2 className="font-display…`),
uppercase labels and page padding — against `scripts/ui/ui-kit-baseline.json`. A file that
gains more fails; imports of the removed `@/components` kit always fail. Clean-ups lower the
baseline with `node scripts/ui/check-ui-kit.mjs --update`.
