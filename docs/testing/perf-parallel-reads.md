# Parallel-reads / performance audit

**Date:** 2026-11-29  
**Program:** Full-product QA Q0b  
**Verdict:** Slowness is mostly **serial await waterfalls** on hot routes, not missing `.in()` helpers. React `cache()` dedupes repeats within a request but does not remove serial dependency edges.

**Convention:** `Promise.all` of batched `.in()` — never per-id round trips when a batch works.

---

## Already correct (contrast)

| Pattern | Where |
| --- | --- |
| `Promise.all` + `.in("event_id")` teams/groups/tracks | `src/services/anaylService.ts` → `fetchTeamsAndGroups` |
| One `.in("team_id")` + `getUsersByIds` | `teamEngine.service.ts` → `getTeamMembersForTeams` |
| Page-level batched composition | `organizer/.../teams/page.tsx` |
| Chunked attendee profiles | `attendee.service.ts` → `getAttendeeProfilesByUserIds` |
| Overview parallel after event | `events/[eventId]/page.tsx` |
| Batched prizes | `listPrizesForTracks` |

---

## Ranked bottlenecks

| ID | File | Pattern | Severity |
| --- | --- | --- | --- |
| PERF-001 | `staffEventAccess.ts` | Assignments fetched twice via `listStaffTeamIdsForEvent` then `listEventStaffAssignments` | P0 |
| PERF-002 | `events/[eventId]/layout.tsx` | 4 waves: event+user → grant → headers → modules | **fixed** (`getEventCore` + grant/modules/hackathon wave) |
| PERF-003 | `HackathonWorkspace.tsx` | assert → mayOpen → data → prizes → getEffectiveConfig → board | P0 |
| PERF-004 | `HackathonTabGate.tsx` | Repeats fat event / hackathon / module before Workspace | P0 |
| PERF-005 | `attendees/page.tsx` | ~8 phases; sheet sync after connections | **fixed** (ACL-first + merged waves) |
| PERF-006 | `permissions.service.ts` `hasModuleAccess` | Per-key multi-wave; no `hasModuleAccessMany` | **fixed** |
| PERF-007 | `ownership.ts` | Serial ACL stacks with layout grant | backlog |
| PERF-008 | `event.service.ts` `getEventByID` | Fat child tables on every ACL/layout/gate | P0 (`getEventCore`) |
| PERF-009 | `anaylService.ts` | `select("*")` all events/regs then sequential teams/expenses | backlog |
| PERF-010 | `exportEventSheet.action.ts` | Per-team await loop vs `*ForTeams` | backlog |

---

## P0 fixes shipped this program

1. **Collapse `getStaffEventGrant` / `userIsEventStaff`** — single assignments fetch; derive team ids; parallel memberships when possible.
2. **`EventService.getEventCore`** — event row only (no checklist/speakers/agenda/forms); used by staff grant + tab gate.
3. **Flatten scoreboard path** — TabGate uses `getEventCore`; Workspace loads scoreboard config via `getHackathonConfigsForTracks` in the same wave as other reads; `staffMayOpenTab` after assert still cache-hits grant.

---

## Deferred

Analytics column projection (PERF-009); export `*ForTeams` (PERF-010); ownership serial ACL stacks (PERF-007); scoreboard Realtime (design-parity residual).

---

## Measure (manual / before-after)

Time organizer Dashboard, Event Overview, Attendees, Scoreboard, Analytics TTFB on local `next start` + `seed:demo` after P0. Record deltas in release notes if measured; otherwise mark **unmeasured** in release-readiness.
