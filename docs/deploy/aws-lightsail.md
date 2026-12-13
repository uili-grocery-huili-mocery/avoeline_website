# Deploying Avoeline on AWS Lightsail (avoeline.aroxes.com)

Owner runbook. One Lightsail instance runs three containers from
`deploy/docker-compose.prod.yml`:

| Container | What it does |
|---|---|
| `app` | The Next.js web app. |
| `cron` | Scheduled jobs: calls `/api/cron/*` (`scripts/cron/jobs.mjs`). Includes the email outbox every minute; without it organizer mail never sends. |
| `cloudflared` | Cloudflare Tunnel. Carries `avoeline.aroxes.com` to `app`. The server has **no open web ports**; TLS, caching and DDoS protection are at Cloudflare. |

Supabase (database, logins, file storage) is project `yeeamedashfyurzoguqs` in Sydney. GitHub Actions builds the image after CI
passes on `main`, pushes it to `ghcr.io` (private), and rolls it out over SSH
(`.github/workflows/deploy.yml`).

Cost: Lightsail 2 GB / 2 vCPU is **$12 a month** (about 8 months of the $100 credit, which
expires 6 June 2027). For a large event, snapshot and move to the 4 GB plan for that week.

---

## 1. AWS (about 20 minutes)

1. **Credits and budget.** AWS console → Billing → Credits: confirm the $100 is there.
   Billing → Budgets → create a **$10 monthly cost budget** with an email alert.
2. **Create the instance.** Lightsail → Create instance:
   - Region: **Sydney (`ap-southeast-2`)**, the same region as the Supabase project
     (`yeeamedashfyurzoguqs`). Keep the app and the database in one region.
   - Platform Linux/Unix, blueprint **OS Only → Ubuntu 24.04 LTS**.
   - SSH key: create a new key pair and download the `.pem` file. Keep it safe.
   - Plan: **$12 (2 GB RAM, 2 vCPU, 60 GB SSD)**. Name: `avoeline-web`.
   - Turn on **automatic snapshots**.
3. **Static IP.** Lightsail → Networking → Create static IP → attach to `avoeline-web`
   (free while attached). You need it for SSH and for GitHub deploys.
4. **Lightsail firewall.** Instance → Networking → IPv4 firewall: keep **SSH (22)** only and
   delete the HTTP (80) rule. Web traffic arrives through the tunnel, not these ports.

## 2. Server setup (10 minutes)

From your computer (Git Bash or PowerShell), with the downloaded key:

```bash
ssh -i path/to/LightsailKey.pem ubuntu@<STATIC_IP>
```

On the server:

```bash
curl -fsSL https://raw.githubusercontent.com/uili-grocery-huili-mocery/avoeline_website/main/deploy/server-setup.sh -o setup.sh
bash setup.sh
exit          # log out and back in so the docker group applies
```

The repository is private, so if that download is refused, copy the file instead from your
computer: `scp -i path/to/LightsailKey.pem deploy/server-setup.sh ubuntu@<STATIC_IP>:` and
run `bash server-setup.sh`.

**Let the server pull the private image (once):** GitHub → Settings → Developer settings →
Personal access tokens → **Tokens (classic)** → scope **`read:packages`** only, no expiry or 1 year.
On the server:

```bash
docker login ghcr.io -u <your-github-username>      # paste the token as the password
```

## 3. Cloudflare Tunnel (10 minutes)

1. Cloudflare dashboard → **Zero Trust** → Networks → **Tunnels** → Create a tunnel →
   **Cloudflared** → name `avoeline-prod`.
2. On the "Install connector" step choose Docker and **copy only the token** (the long value
   after `--token`). It goes into `.env` as `CLOUDFLARE_TUNNEL_TOKEN`. You don't run the
   command shown; the `cloudflared` container does.
3. **Public hostnames** → add:
   - `avoeline.aroxes.com` → Service type **HTTP**, URL **`app:3000`**

   Cloudflare creates the DNS record itself. This needs the `aroxes.com` zone on Cloudflare.
   First delete the existing `avoeline` CNAME that points at Vercel, or the hostname is refused.
4. Cloudflare → SSL/TLS → mode **Full**.

## 4. Secrets on the server (15 minutes)

```bash
cd /opt/avoeline
nano .env        # paste deploy/env.production.example, then fill in every value
chmod 600 .env
```

- Copy values from Vercel → Project → Settings → Environment Variables (Production).
  **Keep `CONNECTIONS_ENCRYPTION_KEY`, `CERTIFICATE_SIGNING_SECRET`, `REGISTRATION_QR_SECRET`
  and `HACKATHON_COMPETE_SECRET` identical to Vercel's**, or existing links, QR codes and
  Google connections stop working.
- Make a new `CRON_SECRET` with `openssl rand -base64 48`.
- Never paste this file into chat, email or a ticket.

## 5. GitHub (5 minutes)

Repository → Settings:

- **Secrets and variables → Actions → Secrets** (encrypted):
  - `LIGHTSAIL_HOST` = the static IP
  - `LIGHTSAIL_USER` = `ubuntu`
  - `LIGHTSAIL_SSH_KEY` = the full contents of the `.pem` file
- **Secrets and variables → Actions → Variables** (public values baked into the browser bundle):
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
    `NEXT_PUBLIC_APP_URL=https://avoeline.aroxes.com`, `NEXT_PUBLIC_SITE_URL=https://avoeline.aroxes.com`,
    `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
  - **`DEPLOY_ENABLED=true`** (the switch that turns deploys on)
- **Environments → New environment `production`.** Optionally add yourself as a required
  reviewer so every production deploy waits for your click.

## 6. Logins on the new domain (10 minutes)

- **Supabase** → Authentication → URL Configuration: Site URL `https://avoeline.aroxes.com`;
  Redirect URLs add `https://avoeline.aroxes.com/**`.
- **Supabase** → Authentication → Hooks → **Send Email** → type **HTTPS**, URL
  `https://avoeline.aroxes.com/api/auth/email-hook` → Generate secret → put it in `.env` as
  `SUPABASE_AUTH_EMAIL_HOOK_SECRET` (see `docs/email-platform-setup.md`).
- **Supabase** → Authentication → Password: enable **leaked password protection**.
- **Google Cloud** → APIs & Services → Credentials → the OAuth client:
  - Authorized JavaScript origins: `https://avoeline.aroxes.com`
  - Authorized redirect URIs: `https://avoeline.aroxes.com/api/connections/google/callback`
    and the Supabase Google sign-in callback shown in Supabase → Auth → Providers → Google.
  - OAuth consent screen: app domain and privacy/terms links on `https://avoeline.aroxes.com`.
- **Google verification:** `gmail.send` is a restricted scope. Submit the app for
  verification now (consent screen → Publish app → Prepare for verification). Until it's
  approved, only test users you list can connect Gmail.
- **Turnstile:** add `avoeline.aroxes.com` to the widget's allowed hostnames.

## 7. First deploy

GitHub → Actions → **Deploy (AWS Lightsail)** → Run workflow (leave `image_tag` empty).
It builds (about 6 minutes), pushes, copies the compose file, restarts and checks health.

Then check:

```bash
ssh ubuntu@<STATIC_IP>
cd /opt/avoeline
docker compose ps                         # app healthy, cron and cloudflared up
docker compose logs --tail=50 cron        # every job should report 200
curl -s http://127.0.0.1:3000/api/health  # {"ok":true}
```

Open https://avoeline.aroxes.com, sign up with the email in `PLATFORM_ADMIN_EMAILS`, and promote the
account in `/admin`. Then run the launch checklist below.

## Launch checklist (on avoeline.aroxes.com)

- [ ] Sign up → onboarding → plan; verification email arrives (from `welcome@`/`no-reply@`)
- [ ] Create, publish and register for a free event; ticket email and QR arrive
- [ ] Paid event: upload payment proof → shows in *Needs attention* → approve
- [ ] Check-in by QR / AVO code
- [ ] Certificate issue + public verify link
- [ ] Connect Gmail (test user) and send a test email
- [ ] Admin → Approvals and Plans load; CMS publish refreshes the home page
- [ ] Delete a throwaway account from Settings

## Day-to-day

| Task | How |
|---|---|
| Deploy | Merge to `main`; it rolls out after CI passes |
| Roll back | Actions → Deploy → Run workflow → `image_tag` = an earlier commit SHA |
| Logs | `docker compose logs -f app` / `cron` / `cloudflared` |
| Restart | `docker compose restart app` |
| Change a secret | edit `/opt/avoeline/.env`, then `docker compose up -d` |
| Big event | Lightsail snapshot → create a 4 GB instance from it → move the static IP |
| Turn deploys off | set `DEPLOY_ENABLED` to `false` |

## Retiring Vercel

When avoeline.aroxes.com has run cleanly for a few days, remove the domains from the Vercel
project and pause it. Disconnect the duplicate **avoeline-website** project now; it fails
every check.
