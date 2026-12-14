# Handing the mobile app to its own repo

Copy these into the Flutter repo, then start Claude Code there.

| From (this repo) | To (Flutter repo) | What it is |
| --- | --- | --- |
| `docs/mobile/CLAUDE.md` | `CLAUDE.md` (repo root) | Rules the agent always follows |
| `docs/mobile/AVOELINE_PLATFORM.md` | `docs/AVOELINE_PLATFORM.md` | Product, architecture, auth, theme, flows, security, gaps |
| `docs/mobile/BUILD_PLAN.md` | `docs/BUILD_PLAN.md` | Phases 0–7 with acceptance checks |
| `docs/mobile-api-v1.md` | `docs/API.md` | The backend contract (re-copy whenever it changes) |

First prompt in the Flutter repo:

> Read CLAUDE.md, docs/AVOELINE_PLATFORM.md, docs/API.md and docs/BUILD_PLAN.md.
> Do Phase 0 only: inventory this old Firebase app and write docs/MIGRATION_NOTES.md
> with your questions for me. Don't change any code yet.

When the app needs something the API doesn't have, bring the spec back to this repo;
it's built and tested here first (`npm run test:api:mobile:local`), then `docs/API.md`
is re-copied.

Owner setup the app needs (outside both repos):
- Google Cloud: iOS + Android OAuth clients; add their client IDs in Supabase →
  Authentication → Providers → Google → Client IDs.
- Supabase → Authentication → URL Configuration: nothing extra (the app uses native
  Google sign-in and email/password).
