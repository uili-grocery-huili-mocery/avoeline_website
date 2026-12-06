# Platform + organizer email setup

## Architecture

| Lane | Transport | From | Reply-To / Bcc |
| --- | --- | --- | --- |
| Platform / SaaS (invites, plan changes, support, notifications) | **Resend** | Lane alias (`notifications@`, `billing@`, …) | Always `info@aroxes.com` |
| Organizer → attendees / certs / bulk / custom event mail | **Google OAuth or SMTP only** | Organizer connection | Organizer From; **no Resend fallback** |
| Auth (confirm signup, reset, magic link, email change, codes) | **Supabase Send Email Hook → Resend** (`/api/auth/email-hook`) | `welcome@` (signup, invite) · `no-reply@` (everything else) | Reply-To `info@`; **no archive Bcc** (links are secrets) |

`Bcc: info@aroxes.com` is an **inbox archive copy** in Hostinger. It does **not** appear in Hostinger’s Sent folder (Resend is the sender).

## Hostinger (`info@aroxes.com`)

1. Create mailbox `info@aroxes.com` (or alias) in Hostinger.
2. Use this address for human replies and the Resend archive Bcc.
3. Do **not** create Hostinger mailboxes for every Resend send-only alias unless you want to receive mail at those addresses.

## Resend domain

1. Add domain `aroxes.com` in Resend → Domains.
2. Publish SPF / DKIM / (optional) DMARC DNS records Resend shows.
3. Wait until domain status is **Verified**.
4. Add send-only aliases (no Hostinger mailbox required):

| Lane | Suggested From |
| --- | --- |
| `notifications` | `notifications@aroxes.com` |
| `events` | `events@aroxes.com` |
| `billing` | `billing@aroxes.com` |
| `onboarding` | `welcome@aroxes.com` |
| `support` | `notifications@aroxes.com` (Reply-To info@) |
| `security` | `no-reply@aroxes.com` (auth: reset, magic link, email change) |
| `default` | `info@aroxes.com` |

5. Env (see `.env.example`):

```bash
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=info@aroxes.com
RESEND_REPLY_TO=info@aroxes.com
RESEND_ARCHIVE_BCC=info@aroxes.com
```

## Code entry points

- Platform: `sendPlatformEmail({ lane, to, subject, react|html })` in `src/lib/email/resend.ts`
- Low-level Resend: `sendEmail` (shared payload; prefer platform helper for SaaS)
- Organizer: `sendViaOrganizerConnection` in `src/features/email/organizerTransport.service.ts` — fail-closed without a connection

## Supabase Auth emails from aroxes.com (Send Email Hook)

Supabase stops sending its own auth emails once the hook is on; our route builds and sends them through Resend.

1. Supabase Dashboard → **Authentication → Hooks** (Auth Hooks) → **Send Email** → enable, type **HTTPS**.
2. URL: `https://<app-domain>/api/auth/email-hook` (must be the deployed HTTPS origin, not localhost).
3. Click **Generate secret**, copy it (`v1,whsec_…`) into the app env as `SUPABASE_AUTH_EMAIL_HOOK_SECRET`, redeploy.
4. Make sure `RESEND_API_KEY` is set in the same environment. If Resend fails, the hook returns an error and Supabase shows it to the user (no silent drop).
5. Test: sign up with email, request a password reset, change email in profile. Check sender, link, and code.
6. Rollback: disable the hook in the dashboard — Supabase resumes its default mailer immediately.

Senders (Hostinger aliases are only for receiving replies; sending is always Resend):

| Email | From |
| --- | --- |
| Confirm signup, invite | `welcome@aroxes.com` |
| Password reset, magic link, email change, reauthentication code | `no-reply@aroxes.com` |
| Plan/billing | `billing@aroxes.com` |
| Event platform notices | `events@aroxes.com` |
| General notifications, support updates | `notifications@aroxes.com` |

## Deliverability checklist (why mail lands in spam)

Spam placement is decided by DNS authentication and reputation, not by which alias sends.

1. **SPF** — one TXT record on the sending domain/subdomain that includes Resend (as shown in Resend → Domains). Only one SPF record per name; merge with Hostinger's include if both exist on the root.
2. **DKIM** — the Resend DKIM records published and **Verified**.
3. **DMARC** — TXT at `_dmarc.aroxes.com`: start with `v=DMARC1; p=none; rua=mailto:info@aroxes.com`, move to `p=quarantine` after ~2 weeks of clean reports.
4. **Custom return-path / MAIL FROM** subdomain from Resend (e.g. `send.aroxes.com`) so SPF aligns.
5. Always send a plain-text part (the hook does), keep subjects plain, no URL shorteners, links on your own domain.
6. Warm up: low volume first; avoid bursts of identical mail to cold addresses.
7. Check a sample with mail-tester.com and Gmail "Show original" (SPF/DKIM/DMARC = PASS).

## Google OAuth (organizer Connect)

1. Google Cloud Console → OAuth client (Web).
2. Authorized redirect URI = `GOOGLE_REDIRECT_URI` (e.g. `https://app/api/email/google/callback`).
3. Scopes: `https://www.googleapis.com/auth/gmail.send`, `email`, `openid`.
4. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `EMAIL_CONNECTION_SECRET` (≥16 chars).

If Google env is incomplete, the Connect Google UI shows setup incomplete; SMTP still works.

## Manual checklist

- [ ] Platform invite/plan email: Resend dashboard shows lane From; Hostinger `info@` receives Bcc; Reply-To is `info@`
- [ ] Organizer Attendees / Certificates: blocked until Google or SMTP connected
- [ ] SaaS owner can provision SMTP on `/admin/organizers/[id]` and revoke it
- [ ] After connect, test send succeeds; disconnect fails closed again
