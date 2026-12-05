# Plastic auto-sync: design

2026-12-04. Status: **approved by the owner 2026-12-04** with a lower read rate; built on branch `claude/plastic-sync`, not committed, not deployed.

## The problem

Half the Comp Wall was reset on 2026-12-03 and VEKT did not show it. Set data only changes when someone runs `tools/plastic-snapshot.ts` and imports by hand. The worker's 10-minute cron closes weeks, bounties and scouts but never reads Plastic. The local database's newest climb is from 2026-11-19 and `sync_runs` is empty: the sync core (`sync/plan.ts`, `sync/apply.ts`) has only ever run on test fixtures.

## What gets built

1. **A Plastic reader the worker can use.** The request code in `tools/plastic-snapshot.ts` moves into `apps/worker/src/plastic/client.ts` (same queries, same browser headers, 300 ms apart, queries only). The tool and the worker both call it. It feeds the existing `toSnapshot`.
2. **A network source**, `plasticSource(env, slug)` in `sync/source.ts`, next to the fixture source. It goes through the existing `runSync` (plan, apply, one `sync_runs` row).
3. **A second cron trigger** just for the sync, so a Plastic problem can never delay week closes or push, and the sync gets its own request budget.
4. **A strip path and an open path** in the planner (see "Resets", the main change).

## Schedule

Changed 2026-12-04 after the owner said 4,000 requests a day was too many and the sync does not need to be that frequent.

- A run every 30 minutes, one gym per run in rotation: **each gym gets a turn every 90 minutes.**
- **A turn is two requests**: a sign-in (a gym's turns are 90 minutes apart and a sign-in lasts an hour) and the gym's wall list, which carries each wall's set id, set date and climb count. Only if that differs from last time does the worker do a full read of the gym (about 31 requests for Silver Street). A full read is also forced every 6 hours, in case an edit does not show in the wall list (unverified without the token), and on the turn after an empty wall was first seen.
- That is roughly **350 requests a day** with two seeded gyms (about 100 for the turns, about 250 for the 6-hourly full reads), plus about 31 for each day a gym's sets change. Under a tenth of the first proposal. A reset shows within 90 minutes; worst case 6 to 7.5 hours if the wall list misses it.
- One gym per run keeps a run under the 50-request limit of Cloudflare's free plan. I could not read which plan the account is on.
- Gyms come from `packages/shared/src/gyms.ts`. A gym with no walls in the database (Katy today) is skipped without calling Plastic. Seeding a gym stays a manual step.
- A turn that finds nothing changed writes no `sync_runs` row; the time of the last check is kept in KV and shown by the admin status.

## The token

- `PLASTIC_REFRESH_TOKEN` becomes a **Worker secret** (you set it; I never see it). Locally it stays in `apps/worker/.dev.vars`. It is currently missing from every checkout, so local runs against real Plastic need you to paste it again.
- The one-hour bearer is cached in the `BLOBS` KV for 50 minutes, so the worker signs in about once an hour, not every run.
- **Rotation.** The 2026-11-27 note says the refresh token never expires and the refresh call returns only a bearer. I could not re-check that today (no token). The code handles both: if Plastic ever returns a new refresh token, the worker saves it in KV and uses it from then on (a worker cannot rewrite its own secret). A newer secret from you always wins.
- **Signing out of Plastic in your browser kills the token.** The sync then stops until you paste a new one.
- **A rejected sign-in backs off.** After a 401 the worker stops trying for 6 hours (or until the secret changes), so a dead token does not hit your work account's login 144 times a day.

## What Plastic will see (please read)

Cloudflare adds a header to every request a worker sends: `CF-Worker: vektclimb.com`. The laptop tool looked like your browser; the worker's requests name the site. Plastic (Kaya's company) could notice or block them. You accepted the terms-of-service risk for laptop reads; this is a step up, so it needs its own yes. It is also unknown whether Plastic accepts requests from a worker at all until a preview deploy tries it.

## When things go wrong

- **Plastic error, timeout, or any one query failing:** the whole read is thrown away. Nothing changes, a failed `sync_runs` row records the HTTP status, and the next turn retries. A partial read is never applied, because a missing wall set would look like a stripped wall.
- **Frozen plan** (malformed data, no walls, or over half the gym's climbs gone with nothing new): nothing changes, a failed row records the reason, the next turn re-checks. It heals by itself when Plastic's data comes back.
- **You find out.** Silent staleness is the original complaint. If a gym's sync has failed or been frozen for 2 hours, the worker sends one web push to the owner account (`OWNER_EMAILS`), and one more when it recovers. `GET /api/admin/sync` (owner only) shows the last run per gym.

## Resets (capture until strip)

Walls in the database are Plastic's zones ("Comp Wall 15"), so "half the Comp Wall" is three or so zones each fully reset.

Today's planner only knows one reset shape: over half a wall's climbs vanish **and** new ones arrive in the same read. That worked for imports weeks apart. Reading every 30 minutes, the strip and the new set will usually arrive in **different** reads, and the current code gets that wrong: the old climbs are marked removed, the set stays open, the new climbs join the old set, and the old captures carry over to the new set. That breaks "a capture lasts until the wall is stripped".

The new rules:

| Plastic shows | VEKT does |
|---|---|
| A wall's climbs all gone, nothing new, **on two reads in a row** | **Strip.** The set ends and banks: whoever holds each bracket banks the set, as `endSetAndBank` already does. The wall reads as stripped. |
| New climbs on a stripped wall | **New set** opens fresh, as `startNewSet` already does. |
| Over half gone and new ones in the same read | Strip and new set together (today's behaviour, unchanged). |
| A few climbs swapped | Removed climbs are marked removed, new ones join the live set. Captures stand (unchanged). |

- **Why two reads for a strip:** banking cannot be undone (XP, banners, an archived set). One empty answer from Plastic must not bank a wall. The cost is that a strip is banked one turn (90 minutes) after it is first seen.
- **Sends on the old set:** every send logged before the strip counts toward who banks. After the strip the old climbs are no longer on the wall to log. Nothing is deleted; climb and ascent rows stay.
- **Mid-week:** the weekly cutoff (Thursday 00:00) already pays holders before a Thursday strip. A strip on any other day banks the set that day; the wall then pays no weekly hold points until someone captures the new set.
- **Climbs entered over a few hours:** the new set opens at the first read that shows climbs, and later climbs join it. Feature climbs are picked from that first batch. See the question below.
- **Not handled:** a brand-new Plastic wall that VEKT has never seen. The run's summary counts them so you can see it; adding a wall stays a seed step.

No database migration is needed for any of this.

## Tests and the local proof

- Source tests with a stubbed `fetch`: happy path for all three gyms' configs, a failed query, a GraphQL error, a 401 with back-off, the bearer cache, a rotated refresh token.
- Planner tests: strip needs two reads, new set on a stripped wall, the carry-over bug stays fixed.
- Scheduled-path test: the right gym on each turn, an unseeded gym skipped, a Plastic failure does not throw out of the cron.
- Local proof: a recorded Plastic response for Silver Street, edited so one wall is reset, run through `runSync` against **a copy** of the local database (the real local one has 279 ascents and banking is permanent), ending with a `sync_runs` row.

## Where it is built

Branch `claude/plastic-sync` in `.claude/worktrees/plastic-sync`, cut from `claude/identity-pass-64072c` (it already contains `main`, `multi-gym` and `claude/check-in-payoff`). Nothing is committed until you ask.

- `apps/worker/src/plastic/client.ts`: the read-only Plastic reader, shared with `tools/plastic-snapshot.ts` (which gains `--record-raw <file>`).
- `apps/worker/src/sync/plasticAuth.ts`: sign-in, bearer cache, rotation, 6-hour block after a rejection.
- `apps/worker/src/sync/scheduled.ts`: the turn, the cheap check, owner alerts. Cron `5,35 * * * *` in `wrangler.jsonc`.
- `apps/worker/src/sync/plan.ts`, `apply.ts`: strip, pending strip and new-set paths; stripped walls stay in the state.
- `apps/worker/src/routes/sync.ts`: `GET /api/admin/sync`, owner only, JSON.
- `tools/sync-plastic.ts`: runs one turn locally against a recorded Plastic answer and a copy of the local database.

## What was checked (2026-12-04)

- Worker tests: 810 pass (47 files), typecheck clean. New: `plastic-client.test.ts` (all three gyms' Plastic ids and hidden walls, failed and GraphQL-error queries, a missing wall set, sign-in cache, 6-hour block, rotation), `sync-scheduled.test.ts` (rotation, Katy skipped, the cheap check, the 6-hour full read, reset, strip over two turns, failure, frozen, owner alert, dead token), `sync-admin.test.ts` (the real owner alert, `/api/admin/sync` owner-only and token-free), and new strip cases in `sync.test.ts`.
- Local run: `tools/sync-plastic.ts` on a **copy** of the local database (the original is untouched). A no-change turn: 31 requests, nothing changed. A Geo 20 reset: the old set (14 climbs, 68 sends) archived and banked (120 XP, one banner), sends and climbs kept, a fresh set of 9 opened, one `sync_runs` row with `resets: 1`. The map shows "Geo 20, fresh set, 0 of 10" at 390 px and desktop (`docs/screenshots/plastic-sync/`).
- **The recording is hand-made**, rebuilt from the 2026-11-22 snapshot, because the token is not on this machine. It proves planning, applying and scheduling, not Plastic's real answers, what `current_set_count` means, or whether the token rotates. With the token, `npx tsx tools/plastic-snapshot.ts --gym sst --record-raw <file>` records a real one and `tools/sync-plastic.ts --recorded <file>` replays it.
- Not checked: the alert reaching a real phone, and whether Plastic answers a Cloudflare worker at all.

## Still open with the owner

- **When setters enter climbs.** The code opens a new set at the first read that shows climbs. If climbs go in one by one, a half-entered wall is announced as a new set and its feature climbs come from that first batch.
- **The first live run** banks every wall reset since the last import (2026-11-19), all at once and for good, and sends new-set notifications.

## Steps that need your yes

1. Commit the branch.
2. Paste the Plastic token into `apps/worker/.dev.vars` (hidden prompt) so a real response can be recorded and replayed locally first.
3. Set the Worker secret: `npx wrangler secret put PLASTIC_REFRESH_TOKEN` (you run it).
4. Make alerts reach you in production: `OWNER_EMAILS`, the VAPID keys, and notifications turned on in VEKT on your phone. Without them a failing sync is silent.
5. A preview deploy, to learn whether Plastic accepts the worker's requests (they carry `CF-Worker: vektclimb.com`) and whether one gym's read fits the plan's request limit.
6. The production deploy. From this branch it also ships the step-5 work and needs remote migrations 0024 to 0026. Rebasing the sync onto what is live would ship it alone. Your call.
7. After the deploy, open `/api/admin/sync` once to see the first turns ran. A sync that never starts raises no alert.

## One question

When do setters enter climbs in Plastic compared with the wall opening to climbers: all at once before it opens, or one by one over the afternoon? If one by one, the new set could wait one more turn (90 minutes) until the list stops changing.
