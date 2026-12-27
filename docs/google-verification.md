# Google Cloud verification notes (Connections)

## Verification status (check before every release)

- **Status on 27 Dec 2026: not confirmed.** Check Google Cloud → Google Auth Platform → Verification
  center. Until Google verifies the app for `gmail.send` and `calendar.events` (sensitive scopes),
  new users who connect Google see the "Google hasn't verified this app" screen, and the app is
  capped at **100 users** who have granted those scopes, counted over its lifetime.
- Sign-in only asks for `openid email profile`, so signing in is not affected by this cap; only
  Settings → Connections → Connect Google is.
- Do not promise "send from your own Gmail" for large launches until verification is done.

## Scopes and justifications

| Scope | Capability | Sensitivity | User-facing reason |
| --- | --- | --- | --- |
| `openid` `email` | Identity | Non-sensitive | Identify the Google account (`sub`) and show the connected email |
| `gmail.send` | `email.send` | Sensitive | Send event mail from the organizer’s address; messages appear in Sent |
| `calendar.events` | `calendar`, `meet` | Sensitive | Create/update/delete only events the platform made; Meet via conferenceData |
| `drive.file` | `drive.files`, `sheets.sync` | Non-sensitive | Open files the user picks or the app creates; never whole-Drive search |

**Never request:** `drive`, `drive.readonly`, any Gmail read/modify scope.

## Demo video outline (sensitive scopes)

1. **gmail.send:** Connect Gmail → send a registration confirmation → show Sent folder + recipient inbox.
2. **calendar.events:** Connect Calendar → schedule interview with “Add to calendar” → show event (and Meet link if opted in) → cancel/remove.

## Privacy policy — Google section (paste into Admin → Website → Legal → Privacy)

Add this as its own section of the Privacy Policy and publish a new version. Google's reviewers look
for the exact "Limited Use" sentence, so keep it word for word.

```markdown
## Google account data

### Signing in with Google
If you sign in with Google, we receive your name, email address and profile picture
(scopes: `openid`, `email`, `profile`). We use them only to create and secure your Avoeline account.
Signing in does not give Avoeline access to your Gmail, Calendar or Drive.

### Connecting Google (organizers and vendors, optional)
You can choose to connect your Google account in **Settings → Connections**. Only then do we ask for:

| Permission | What Avoeline does with it |
|---|---|
| Send email on your behalf (`gmail.send`) | Sends the emails you start from Avoeline (registration confirmations, tickets, reminders, judge and team invites) from your own Gmail address. We cannot read, search or delete your mail. |
| Calendar events (`calendar.events`) | Creates and updates calendar entries for the events and sessions you choose to sync. |
| Drive files (`drive.file`) | Creates files and folders when you run "Back up to my Drive" or export a sheet, and opens only files you pick or that Avoeline created. We cannot see the rest of your Drive. |

We use this data only to provide the features you turn on. We do not sell it, use it for
advertising, or use it to build or train AI or machine-learning models, and we do not let
anyone else do so. People at Aroxes do not read this data unless you ask us to (for example
in a support request), it is needed for security or abuse investigation, or the law requires it.

Your Google tokens are stored encrypted (AES-256-GCM). You can disconnect at any time in
Settings → Connections, or at https://myaccount.google.com/permissions. When you disconnect,
we delete the stored tokens; emails already sent and files already created in your Drive stay
yours.

**Avoeline's use and transfer of information received from Google APIs will adhere to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements.**
```

## Workspace admin allow-list

If your Google Workspace blocks unverified apps, ask your admin to allow the OAuth client ID shown on the Connections “blocked by admin” note (`GOOGLE_OAUTH_CLIENT_ID`).

## Environments

- **Dev:** OAuth consent Testing mode; add test users.
- **Prod:** Separate Cloud project; authorized domains; privacy + terms URLs on your domain; enable Gmail, Calendar, Drive, Picker, Sheets, Docs APIs as features ship.

## Verification submission checklist (docs/17 §11)

1. **Separate Cloud projects** for development and production (never share OAuth clients).
2. **OAuth consent screen:** app name, logo, support email, authorized domains; privacy policy + terms hosted on `aroxes.com` (or production domain).
3. **Domain verification** for the production site before submitting sensitive scopes.
4. **Testing mode limits:** max 100 test users; refresh tokens expire after 7 days — plan verification early.
5. **Sensitive scopes** (`gmail.send`, `calendar.events`): record demo videos per outline above; submit only after demos are ready.
6. **Non-sensitive** `drive.file`: include in consent but does not require the same sensitive-scope review.
7. **Workspace allow-list note:** keep the blocked-by-admin copyable note (see above) for university/corporate admins.
8. **Publish** the OAuth app only after Google approval for production traffic; keep Testing mode for staging.
