# Test matrix — load + security + plan isolation + release gate (T6 / T7 / T9 / T10)

Feature × layer. Load cells from docs/25 A5; security cells from T7; plan/tenant from T9; gate from T10. See [load-report.md](load-report.md), [security-report.md](security-report.md), [plan-isolation-report.md](plan-isolation-report.md), [release-readiness.md](release-readiness.md).

| Feature | Role | Layer | Risk | Coverage |
| --- | --- | --- | --- | --- |
| Public event page | guest | load | volume | Scripted in `tests/load/public-event.js` (300 VUs, 5 min, p95 < 800 ms, errors < 1%). Run not executed — see [load-report.md](load-report.md). |
| Directory search (`/events`, `?q=`) | guest | load | volume | Scripted in `tests/load/directory.js` (50 VUs, 2 min). Run not executed. |
| Registration burst | guest | load | money | Not run. Later T6 pause. |
| Check-in | staff | load | data | P12: `npm run test:load:checkin` (`tests/load/checkin-burst.ts`) — 20 scanners × 5/s × 10 s, 30% double scans, real `writeCheckIn` path, exactly-once verdict; local Supabase only. Logic unit-tested; **run pending a local stack**. k6 HTTP variant after the P9 scanner API. |
| Hackathon submit / scoreboard | guest | load | volume | Not run. Later T6 pause. |
| Mixed soak | mixed | load | volume | Not run. Later T6 pause. |
| Route Handlers (unauth / malformed) | guest | security | authz | `tests/security/authz-http.mjs` + Postman Negative — local pass |
| Headers / CSP / CORS / leak denylist | guest | security | transport | `tests/security/transport.mjs` — 10/10 local |
| XSS / CSV / SSRF / upload spoof | n/a | security | injection | `tests/security/__tests__/*` corpus — unit pass |
| npm audit / advisors / secrets | n/a | security | deps | `deps.mjs` + MCP advisors; osv/gitleaks/ZAP not executed |
| Abuse (prices, rate limit, tokens) | n/a | security | abuse | Unit pass; live capacity/QR IDOR deferred |
| Double-tap / pending | guest/organizer | ui | money/data | `assertSingleSubmit` + `client_request_ids` — see [ui-sweep-report.md](ui-sweep-report.md) |
| Axe / contrast | guest/organizer | ui | a11y | `e2e/t8/screens/*` |
| Visual light/dark | guest | ui | visual | 390/768/1280/1536 baselines |
| Link crawl | guest | ui | links | `e2e/t8/crawler.spec.ts` |
| Plan Social Lite nav/URL | organizer | plan | gating | `e2e/t9/plan-gating.spec.ts` — Marketplace/Designer/Ushers hidden + LockedModulePanel |
| Plan Partial / Full | organizer | plan | gating | Partial certs OK / vendor locked; Full unlocked — Playwright |
| Overrides grant/expiry | organizer | plan | gating | `tests/security/authz-tenant.mjs` + `resolveModuleAccess.test.ts` |
| Event Vendors / booking MODULE | organizer | plan | gating | Layout gate + `createBookingFromForm` / external vendors / `assertEventActor` |
| Cert / hackathon MODULE | organizer | plan | gating | `issueCertificates` MODULE + hackathon tabs in `assertEventActor` |
| Designer / Ushers API | organizer | plan | gating | N/A (page lock only; no mutating RH) |
| Vendor booking IDOR | vendor | isolation | authz | Playwright + page `notFound` when vendor mismatch |
| Public event locked CTA | guest | plan | gating | authz-tenant public HTML + Playwright |
| Tenant org A≠B bookings | vendor/org | isolation | authz | seed fixtures + DB row assert in authz-tenant |
| Release gate | n/a | release | gate | [release-readiness.md](release-readiness.md) — **NO-GO** (load/email/Lighthouse) |
| CI PR Postman | guest | api | authz | `.github/workflows/ci.yml` after `next start` |
| CI merge E2E smoke | guest | e2e | smoke | `test:e2e:smoke` on push main |
| CI nightly security/k6 | mixed | security/load | baseline | `nightly-local.yml` |
| Prod read-only smoke | guest | api | smoke | `prod-smoke.yml` / `test:prod-smoke` |

## Modular platform (P0–P11, added P12)

Automated = in `npm run test:unit` (all passing at P12). Manual = steps in [p12-module-qa.md](p12-module-qa.md).

| Feature | Role | Layer | Risk | Coverage |
| --- | --- | --- | --- | --- |
| Google sign-up keeps organizer/vendor role (P0) | guest | unit + manual | auth | `oauthRoleUpgrade.logic.test.ts`; manual §1 |
| Auth emails from aroxes.com via hook (P1) | guest | unit + manual | email | `authEmailHook.logic.test.ts` (signature, no passwords); manual §1 (Mailpit / allowed inboxes only) |
| Module access precedence (deny > grant > override > club > install > plan) (P2) | organizer | unit | gating | `resolveModuleAccess.test.ts`, `tenantModules.logic.test.ts`, `moduleGates.regression.test.ts` |
| Plan limits warn/enforce (events, attendees, import) (P3) | organizer | unit + manual | money | `planLimits.logic.test.ts`; manual §2 with `PLAN_LIMITS_MODE=enforce` on local |
| Modules page install → payment → admin approve → access (P4) | organizer/admin | unit + manual | money | `modulesCatalog.logic.test.ts`; manual §3 |
| Onboarding event types → recommended plan/modules (P5) | organizer | unit + manual | ux | `recommendations.logic.test.ts`; manual §4 |
| Tenant storage quota + Drive backup (P6) | organizer | unit + manual | data | `storageQuota.logic.test.ts`, `eventFolders.logic.test.ts`; manual §5 |
| Import v2: unique ID upsert, teams, paid confirm (P7) | organizer | unit + manual | data | `attendeeImport.logic.test.ts`; manual §6 |
| Email queue caps / bulk lane / multi-day (P8) | organizer | unit + manual | email | `capacityMath*.test.ts`, `registrationEmail.test.ts`; manual §7 (needs `/api/cron/email-outbox`) |
| Certificates: QR/images in PDF, design import, AI fields (P10) | organizer | unit + manual | data | `qrAndAssets`, `designImport.logic`, `renderCertificate` tests; manual §8 |
| Certificate verify after event deletion, AVO- codes, seal (P10) | guest | unit + manual | trust | `verification.logic.test.ts` (hash, HMAC, tamper); manual §8 |
| Hackathon switch + assign to competitions (P11) | organizer | unit + manual | data | `hackathonModule.logic.test.ts`; manual §9 |
| Check-in exactly-once under burst | staff | load | data | See the Check-in row above |
| Cross-tenant: organizer A cannot touch organizer B's modules, certificates, imports | organizer | isolation | authz | New actions call `assertOwnedEvent` / `assertEventActor`; add cases to `authz-tenant.mjs` on the next T9 run |
