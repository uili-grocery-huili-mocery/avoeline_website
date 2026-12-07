# Avoeline — Project Memory for Claude Code

Avoeline is an event management SaaS by **Aroxes** (founder: Sheharyar Rana). Events and hackathons share one entity (`isHackathon` flag). Full history, decisions, open bugs and the document index are in `docs/PROJECT_CONTEXT.md` — read it before large tasks.

## Stack
Next.js (App Router, TypeScript, Tailwind) · Supabase (Postgres, Auth, Storage, Realtime; migrated from Firebase, no data migrated) · Vercel today, moving to a self-hosted Hostinger KVM 4 VPS (Docker, Caddy, Redis, workers) — see `plans/2026-12-06-modular-multi-tenant-platform.md` · Resend (platform mail) · Google OAuth connections (Gmail send, Calendar, Drive) · Gemini API · Vitest, Playwright, k6, ZAP, Mailpit, Postman CLI · GitHub Actions.

## Tenant model
SaaS owner → departments → clubs; organizers and vendors. Access via `can()`, `hasModuleAccess()`, `access_grants`, feature overrides and plan gating (Vendor Store, Ushers, AI Designer can be excluded from a plan).

## How to work
- Read the relevant spec in `docs/` first; `docs/ENGINEERING_RULES.md` and its Definition of Done apply to every change.
- Small, reviewable changes. Run typecheck, lint and tests before saying done.
- Use shared components and theme tokens only. All colors come from `src/styles/theme.tokens.json` (generates `src/styles/theme.css`; change the theme with `npm run theme:apply -- DESIGN.md`), shared UI from `src/shared_components/ui` — see `docs/architecture/theme.md`; no hardcoded colors.
- Never ask for, print or commit secrets. Never put secrets in prompts.
- Ask before destructive DB or migration changes. Migrations are additive and reviewed.

## Non-negotiable product rules
1. **Email origin.** Platform mail (account, billing, system) goes via Resend from notifications@/events@/billing@aroxes.com, Reply-To info@aroxes.com. Organizer-initiated mail (to attendees, judges, access invites) goes ONLY through the organizer's connected Google account (Gmail `gmail.send`). No SMTP.
2. **Never email passwords** or secrets.
3. **Registration data belongs to the organizer.** Platform only gets opt-in consent for its own marketing. No hidden attendee-data exports.
4. **Server decides** pricing, offers, capacity, gating and registration state. Use `getRegistrationState()` as the single source. One offer per registration.
5. **QR codes and certificate PDFs are rendered on demand, never stored.** Certificates are JSON templates with small embedded assets.
6. **Files policy** (changed 2026-12-06). All files live in the tenant's own Supabase storage under `tenants/{tenant_id}/…`, counted against the plan's storage quota; public images compressed. Nothing goes to the organizer's Drive until they connect Google and explicitly run "Back up to my Drive", which copies an organized folder tree.
7. **Google scopes** limited to `openid email profile`, `gmail.send`, `calendar.events`, `drive.file`. PKCE + one-time state; refresh tokens AES-256-GCM encrypted.
8. **Plan gating** always through `hasModuleAccess()`.
9. **Removed features — do not reintroduce:** online mode, mentors, announcements, judging rubric, separate leaderboard (use per-competition scoreboard), competitors tab, competition type dropdown (use a CTF checkbox), roster locks/submission deadline fields on add-competition.
10. **Short codes** `AVO-XXXXXX` for human use; long token for tickets. CTF flags stored hashed.
11. **Marketing claims** must match what is actually shipped; mark unbuilt items as "coming soon".

## Testing and safety
- Real test emails limited to: sheharyarrana2003@gmail.com, eventflow355@gmail.com, muhammadsheharyarshahzadrana@gmail.com; avoeline@gmail.com for Google. Everything else goes to Mailpit.
- Google sign-in in tests uses a manually created session only.
- Load/security testing only against local or staging, never production.
