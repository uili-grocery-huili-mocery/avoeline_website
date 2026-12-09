# Full-product QA + parallel-call performance

**Status:** done  
**Date:** 2026-11-29

## Shipped

1. **Q0** — [`docs/testing/full-qa-matrix.md`](../docs/testing/full-qa-matrix.md): 181 pages + 22 routes.
2. **Q0b** — [`docs/testing/perf-parallel-reads.md`](../docs/testing/perf-parallel-reads.md); P0: `getStaffEventGrant` single assignments fetch, `EventService.getEventCore`, scoreboard batched configs / TabGate core.
3. **Q1** — AUTH-A fixed (overview/certificates/speakers/vendors `assertEventActor`); AUTH-D fixed (unlock + unsubscribe secrets).
4. **Q2** — security unit 40/40; advisors recorded; cron fail-closed code review; live authz-http deferred.
5. **Q3–Q4** — gaps documented; live J1–J11 / role crawl deferred (`QA-LIVE`).
6. **Q5** — [`docs/testing/full-qa-gaps.md`](../docs/testing/full-qa-gaps.md); release-readiness updated (**NO-GO** honest).

## STOP

Program complete. Follow-ups: live crawl, load, T5 email, AUTH-B/C/F/G, PERF-005–010.
