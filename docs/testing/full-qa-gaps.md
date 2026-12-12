# Full QA gaps

**Date:** 2026-12-05 (updated)  
**Program:** Full-product QA Q1–Q5 + follow-up bugfix

---

## Auth (Q1)

| ID | Sev | Status | Finding | Action |
| --- | --- | --- | --- | --- |
| AUTH-A | high | **confirmed → fixed** | Overview, certificates, speakers, vendors SSR loaded without `assertEventActor` | Added `assertEventActor` before data loads |
| AUTH-B | medium | **confirmed → fixed** | Attendees overlapped actor with `getRegsOfEvent` (PII before redirect) | ACL-first; then batched regs + related reads |
| AUTH-C | medium | hypothesized, deferred | `quotationTemplates` `requireSelfOrAdmin` without S9 | Backlog |
| AUTH-D | high | **confirmed → fixed** | Access unlock fell back to service-role / `"dev-access-unlock"`; unsubscribe sliced service-role | Unlock → `requireRegistrationQrSecret`; unsub → EMAIL/CRON/UNSUBSCRIBE ≥16 only |
| AUTH-E | medium | by design | Capability tokens (ticket/judge/apply) | Abuse RL already on many; backlog for matrix probes |
| AUTH-F | medium | hypothesized, deferred | Clubs non-president child routes | Backlog |
| AUTH-G | medium | noted | ~64 legacy actions without `safeAction` | Discipline backlog |
| AUTH-H | high | **confirmed → fixed** | Google OAuth dropped role / trigger defaulted attendee; `next` skipped onboarding; `/\` open redirect; Google sign-in lost `?next=` | `?role=` + intent cookie upgrade; `resolvePostAuthDestination`; `safeNextPath`; sign-in passes `next` |
| AUTH-I | medium | **confirmed → fixed** | Setup wrong-role → bare sign-in; promote → public sign-in; `requireRole` omitted `next` | Landing / `/admin/signin` / `signInPath(x-pathname)` |

---

## Security (Q2)

| Check | Result |
| --- | --- |
| `npm run test:security:unit` | Re-run after this fix batch |
| Scoreboard + consent unit | Prior **17/17**; re-run with unit suite |
| Cron authorize (code review) | All 8 routes fail closed when `CRON_SECRET` unset |
| Advisors | INFO×91 RLS-no-policy (service-role pattern); WARN citext public; WARN `get_public_stats` anon DEFINER (intentional); WARN Auth leaked-password **off** (dashboard); DEFINER helpers for staff/org |
| Live authz-http / Postman / ZAP | **Not executed** (no local `next start` this session) |

---

## Perf (Q0b)

| ID | Status |
| --- | --- |
| PERF-001 staff grant double-fetch | **fixed** |
| PERF-002 event layout waves | **fixed** (`getEventCore` + `hasModuleAccessMany` + grant/modules wave) |
| PERF-003/004 scoreboard path | **fixed** (batched configs + TabGate core) |
| PERF-005 attendees phases | **fixed** (ACL-first + merged Promise.all) |
| PERF-006 `hasModuleAccessMany` | **fixed** (+ organizer nav / staff) |
| PERF-008 fat `getEventByID` on ACL/gate | **fixed** (`getEventCore`) |
| PERF-007/009/010 | Deferred — see `perf-parallel-reads.md` |

---

## Flows / crawl (Q3–Q4)

| Layer | Status |
| --- | --- |
| J1–J11 live smoke | **Not executed** — no `seed:demo` + headed browser this session; matrix rows remain for follow-up |
| Static inventory crawl | **181 pages + 22 routes** inventoried in `full-qa-matrix.md` |
| AUTH-A pages | Code-gated (notFound without actor) |
| Redirect scan | Confirmed bugs AUTH-H/I fixed in code |

Smoke column in matrix: treat inventoried public/marketing as `static-ok`; gated routes `pending-live` unless code-proven deny.

---

## Self-serve account delete (2026-12-10)

Code shipped (`DeleteAccountPanel` + `deleteOwnAccountAction`). **Live purge smoke is destructive** — only on disposable local/staging accounts; never as a casual production check. Unit coverage is confirm/owner guards only.

## Release impact

Still **NO-GO** overall for load/email live: load unmeasured, live email/Google (T5) not run, live URL smoke incomplete. Authz + parallel-read + redirect fixes shipped in code.
