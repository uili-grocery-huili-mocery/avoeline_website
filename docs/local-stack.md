# Local stack (Docker + Supabase) — safe testing without touching real data

`.env.local` points at the cloud Supabase project. Everything below runs against a
**local** Supabase in Docker instead; `.env.local` is never changed.

## One-time

1. Install **Docker Desktop** (Windows: enable the WSL 2 backend when asked) and start it.
2. In the repo: `npm run db:local:start` — first run downloads the Supabase images (a few minutes).
3. `npm run db:local:reset` — creates the database from every migration in `supabase/migrations`.
4. `npm run seed:local` — platform owners + demo organizers, vendors, events (passwords are not printed; see `docs/TESTING.md`).

## Every day

| Command | What it does |
| --- | --- |
| `npm run db:local:start` / `db:local:stop` | Start / stop the local Supabase containers |
| `npm run dev:local` | The app on http://127.0.0.1:3000 using the local DB, Auth and Storage (`APP_ENV=local`, no Resend key → mail goes to the dev sink/log) |
| `npm run db:local:status` | URLs and keys of the local stack |
| `npm run db:local:reset` | Wipe the local DB and re-apply all migrations (then `seed:local` again) |
| `npm run test:load:checkin:local` | The P12 check-in burst test against the local stack |

Local tools: Studio (tables, auth users, storage) http://127.0.0.1:54323 · auth emails (sign-up / reset links) http://127.0.0.1:54324.

## Safety

- `dev:local`, `seed:local` and `test:load:checkin:local` read URLs/keys from `supabase status` and refuse to start unless the Supabase URL is on this machine.
- Seed, cleanup and wipe scripts now refuse a cloud Supabase URL by default (the guard used to check only `BASE_URL`). To target a cloud project on purpose, set `ALLOW_REMOTE_SUPABASE=1` for that one command.
- Google sign-in and Google connections still go to real Google; use the test accounts in `CLAUDE.md` only.
