# K5 Log any date, and a note: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A climber can log a send for an earlier day (the send lands in that day's session, week and pyramid), and can add a private note to a send after logging.

**Architecture:** One new optional wire field `day` ("YYYY-MM-DD", the gym's local calendar day) on `LogSendSchema`. The server turns it into gym-local noon of that day, ignores geo for it, and marks it repeat when the climb already has a send; the existing `stale` / `game_off` rules already keep it out of territory. Readers that group or window by `logged_at` move to `effective_at`. A note is a nullable `ascents.note` column set through its own PUT route with an offline queue modelled on `tagQueue`.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack, Vitest (web tests use `renderToStaticMarkup` and `vi.mock`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §3.7 and §11 K5. Survey with file:line for everything below: `docs/overnight/k5-survey.md` (read §2, §3, §4 before touching `log.ts` or a reader).

## Global Constraints

- Done when: a send logged for last Tuesday lands in last Tuesday's session (spec K5).
- Core screens are game-free: no XP, territory, tier or holder wording in anything added, game on or off.
- A back-dated send never counts for territory, takes, capture XP, the fresh bar, bounties, placement or holds, game on or off.
- `tappedAt` keeps meaning "when LOG was pressed"; an offline replay (old `tappedAt`, no `day`) behaves exactly as today.
- `day` is optional; absent = today's behaviour. A `day` equal to the gym's local today behaves as no `day`.
- Gym-local time zone everywhere (`gym.timezone`, `localDay`), never the device's.
- Limits: `day` may not be in the future; not earlier than the climb's set start day; not more than 84 days back (the You window, `routes/sessions.ts:11`). Reject reason `bad_day`.
- Note: private to its owner, at most 500 characters, trimmed, never in the feed or any public payload. Included in the CSV export (`routes/export.ts`) and covered by account purge (`purge.ts`).
- Migrations: next is `0058`; additive and idempotent in effect (`ALTER TABLE ... ADD COLUMN`), no data rewrite. The append-only trigger blocks DELETE only; UPDATE of `note` is allowed.
- Don't touch `apps/web/src/setter/`, shared tokens, the tab bar or shared UI components.
- Phone-first: controls at least 44×44 px; the When row must not overflow at 390 px (`e2e/check-in.spec.ts:314`).

## Review Focus

- A client sends `day` plus real `geo`: no visit row, no territory, `geo_status` not proven.
- `day` before the set started, after it ended, in the future, malformed, or more than 84 days back: rejected `bad_day` (or `set_ended_before_tap`), never saved.
- Two sends for the same climb, today's first and last Tuesday's second: the second is a repeat; XP once per climb.
- Offline replay of an old queued send without `day` still lands on its tap day, unchanged.
- Gym time zone differing from the device: "yesterday" picked at Houston lands on Houston's yesterday, whatever the phone's zone.
- Game off: back-dated send saved as `game_off`, appears in sessions, weeks, pyramid.
- A note on someone else's send, a missing send, or a note over 500 characters: refused; a note queued offline survives until the send is on the server.

---

### Task 1: The `day` field on a send (shared + worker)

**Files:**
- Modify: `packages/shared/src/api.ts` (`LogSendSchema` ~360, `LOG_REJECT_REASONS` ~386), `packages/shared/src/api.test.ts`
- Modify: `apps/worker/src/routes/log.ts` (`effectiveAt` at :291 and :307, `provenAt` :285, `isRepeat` :321), `apps/worker/src/visits.ts`
- Test: `apps/worker/test/log.test.ts`, new `apps/worker/test/log-day.test.ts`

**Interfaces:**
- Produces: `LogSendSchema.day?: string` matching `^\d{4}-\d{2}-\d{2}$`; reject reason `'bad_day'`; `gymNoonMs(day: string, tz: string): number` exported from `apps/worker/src/visits.ts` (the instant of 12:00 local on that calendar day in `tz`, DST-safe; `localDay(gymNoonMs(d, tz), tz) === d`).
- Consumes: `localDay(ms, tz)`, `isOpenAt`, the existing reason precedence in `log.ts`.

- [ ] **Step 1: Write failing tests** in `log-day.test.ts` (copy the fixture style of `log.test.ts`): `day` = 3 days ago for a climb live since 10 days: 200, `effective_at` equals `gymNoonMs(day, gym.timezone)`, `counts_for_territory = 0`, `reason` is `stale` (game on) or `game_off` (game off), no `visits` row, `geo_status` is `none` even with a verified `geo`; `day` tomorrow, `day` = 90 days ago, `day` = 'not-a-date', `day` before the set's `started_at`: each rejected `bad_day`; `day` equal to local today behaves as no `day` (proven geo still counts); second send of an already-sent climb with `day` is saved `is_repeat = 1` and pays no second XP; `gymNoonMs` unit cases across a DST change and for a non-US zone; `LogSendSchema` accepts and rejects `day` values in `api.test.ts`.
- [ ] **Step 2: Run to confirm RED** (`npx vitest run --root apps/worker --maxWorkers=2 test/log-day.test.ts`).
- [ ] **Step 3: Implement** `gymNoonMs` in `visits.ts`; add `day` to the schema and `bad_day` to `LOG_REJECT_REASONS`; in `routes/log.ts`, when `s.day` is set and differs from `localDay(now, tz)`: validate the limits above (reject `bad_day`), compute `effectiveAt = gymNoonMs(day, tz)` clamped into `[set.started_at, ended_at - 1]` (if the clamped instant leaves that local day, reject `bad_day`), force `provenAt = false` and write no visit, force `isRepeat` when the climb already has a unique send. Update the client-visible reject handling list if `bad_day` needs a message (check how `set_ended_before_tap` is rendered in `apps/web/src/log/`).
- [ ] **Step 4: Run** worker and shared suites and typecheck: all green.
- [ ] **Step 5: Commit** `feat(log): a send can carry the gym-local day it happened (K5)`.

---

### Task 2: Readers use `effective_at`

**Files:**
- Modify (select `a.effective_at AS at` instead of `a.logged_at AS at`; keep windows where noted): `apps/worker/src/routes/sessions.ts` (:43,47-58), `feed/sessions.ts` (:16, window :21 stays on `logged_at`), `routes/sessionDetail.ts` (:58), `routes/sessionPrivacy.ts` (:34-38), `routes/progress.ts` (:23-26), `routes/weeks.ts` (:17-20), `routes/projects.ts` (:118,121), `routes/climb.ts` (:157-159 sort by `effective_at`).
- Test: the existing route tests plus one new case each.

**Interfaces:**
- Consumes: nothing new. Keep on `logged_at`: the hourly cap, inbox items, crew activity, feed suggestions, milestones (survey §4).

- [ ] **Step 1: Write failing tests**, one per reader, where `logged_at` is today and `effective_at` is last Tuesday: sessions (`GET /api/me/sessions` returns a session on Tuesday's `day` containing the send), session detail for Tuesday opens, session privacy toggle for Tuesday returns 200 (not 404), weeks places it in Tuesday's week, progress pyramid `d30` counts it and the "first send per climb" ordering follows `effective_at`, projects' sent date, climb page senders order, feed shows the Tuesday session card for the climber's own followers' view without flooding (window on `logged_at`).
- [ ] **Step 2: Run to confirm RED.**
- [ ] **Step 3: Implement** the column swaps; for `feed/sessions.ts` the grouping uses `effective_at` while the window stays on `logged_at` (a long-ago day must not flood the feed).
- [ ] **Step 4: Run** the full worker suite (fixtures set both columns equal, so old assertions must stay green) and typecheck.
- [ ] **Step 5: Commit** `fix(sessions): sessions, weeks and the pyramid read when a send happened (K5)`.

---

### Task 3: A note on a send (worker)

**Files:**
- Create: `apps/worker/migrations/0058_ascent_note.sql`
- Modify: `packages/shared/src/api.ts` (`NoteBodySchema`, session detail send type gains `note: string | null`), `apps/worker/src/db/schema.ts` if the schema is mirrored there, `apps/worker/src/routes/sessionDetail.ts`, `apps/worker/src/routes/export.ts`, a new `PUT /api/me/sends/:clientId/note` (put it with the other `/me` send routes, e.g. `routes/tags.ts` or `routes/me.ts`, whichever holds `PUT` tag routes).
- Test: `apps/worker/test/ascent-note.test.ts`

**Interfaces:**
- Produces: `NoteBodySchema = z.object({ note: z.string().trim().max(500) })` (empty string clears the note); `ascents.note TEXT NULL`; route returns `{ ok: true }`; 404 `no_send` when the client id isn't the caller's; session detail rows carry `note` for the owner only.

- [ ] **Step 1: Write failing tests**: set a note on own send (200, stored trimmed); empty string clears it; 501 characters rejected (400); another player's `clientId` returns 404 `no_send` and changes nothing; signed out 401; incomplete profile 403 (`requirePlayer`); `GET` session detail shows the note to its owner and not to another viewer or in the feed payload; CSV export has a note column; purge removes it (check `purge.ts` covers `ascents` rows already).
- [ ] **Step 2: Run to confirm RED.**
- [ ] **Step 3: Implement** the migration (`ALTER TABLE ascents ADD COLUMN note TEXT`), schema, route (`UPDATE ascents SET note = ? WHERE client_id = ? AND user_id = ?`, check `meta.changes`), detail and export.
- [ ] **Step 4: Run** worker and shared suites, typecheck.
- [ ] **Step 5: Commit** `feat(log): an optional private note on a send (K5)`.

---

### Task 4: The date picker on the log (web)

**Files:**
- Modify: `apps/web/src/log/checkIn.ts` (`LogWhen`, `tappedAtFor`, `canTake`), `apps/web/src/log/queue.ts` (`wire()` :48, `QueuedSend`), `apps/web/src/map/WallSheet.tsx` (state :472, chips :998-1006, `onLog` :549-631), `apps/web/src/climb/ClimbScreen.tsx` (`onLog` :109-137)
- Create: `apps/web/src/log/LogWhenPicker.tsx` (the shared When row: Today / Yesterday / Pick a date)
- Test: `log/checkIn.test.ts`, `log/queue.test.ts`, new `log/LogWhenPicker.test.tsx`, `e2e/check-in.spec.ts`

**Interfaces:**
- Produces: `type LogWhen = 'today' | string` where the string is `YYYY-MM-DD` in the gym's zone; `gymToday(tz: string, now?: number): string` and `gymYesterday` in `checkIn.ts`; `dayFor(when: LogWhen, tz: string): string | undefined` (undefined for today); the send carries `day` only when not today, and `fix=false` for it. `LogWhenPicker({ value, onChange, min, max })` with a native `<input type="date">` (`max` = gym-local today, `min` = the climb's set start day or 84 days back, whichever is later) and a one-tap confirm line "Logging for Tue 2 Dec" for a past date.
- Consumes: Task 1's `day` field and `bad_day` reject.

- [ ] **Step 1: Write failing tests**: `dayFor('yesterday', 'America/Chicago')` at a fixed `now` crossing midnight in another zone; `wire()` copies `day`; the picker markup shows Today/Yesterday pressed state and the date input with `min`/`max`; `canTake` stays false for any non-today value; the e2e row no longer overflows at 390 px and the sent request body carries `day` for a picked date and no `fix`.
- [ ] **Step 2: Run to confirm RED.**
- [ ] **Step 3: Implement** the picker, replace `tappedAtFor` by `day` (delete it and its tests), wire `day` through `WallSheet.onLog` and `ClimbScreen.onLog` (climb page gets the same picker above its Log buttons), reset to today after a log, show the `bad_day` reject as one plain line ("That day isn't open for this climb").
- [ ] **Step 4: Run** web suite, typecheck, e2e `check-in.spec.ts`, `log.spec.ts`, `log-anywhere.spec.ts`, `sessions.spec.ts`, `goal-streak.spec.ts` (mobile). Restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --`.
- [ ] **Step 5: Commit** `feat(log): pick the day a send happened (K5)`.

---

### Task 5: The note after logging (web)

**Files:**
- Create: `apps/web/src/log/NoteStep.tsx`, `apps/web/src/log/noteQueue.ts` (model it on `tagQueue.ts`: hold until the send is on the server, retry on `no_send`)
- Modify: `apps/web/src/log/TickMoment.tsx` (:300-307), `apps/web/src/log/TagOnly.tsx` (:21-22), the session page send rows (owner view) to show the note
- Test: `log/noteQueue.test.ts`, `log/NoteStep.test.tsx`, `log/TagOnly.test.tsx`

**Interfaces:**
- Produces: `NoteStep({ run }: { run: TickRun })`: one optional note per log (one text area, 500 limit counter, "Add a note" collapsed by default, ≥44 px), saved through `noteQueue` for the first synced or queued send of the run; wording game-free.
- Consumes: Task 3's PUT route, the `TickRun` type (`TickMoment.tsx:41`).

- [ ] **Step 1: Write failing tests**: queue holds a note until its send syncs then PUTs it, keeps it on 404 `no_send`, drops it on success; markup shows "Add a note" collapsed and the counter; `TagOnly` and `TickMoment` include the step; the session page shows an existing note to its owner.
- [ ] **Step 2: Run to confirm RED.**
- [ ] **Step 3: Implement** queue, step, wiring, session-page display.
- [ ] **Step 4: Run** web suite, typecheck, e2e map/log/log-anywhere.
- [ ] **Step 5: Commit** `feat(log): add a note after logging (K5)`.
