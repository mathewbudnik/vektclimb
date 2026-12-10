# K5 survey: log any past date, plus a note

Read-only map of how a send is logged today (worktree `setter-map-filter-e327e5`, 2026-12-09). Paths are from the repo root. Spec: `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §3.7 and §11 K5.

## Headline

- A back-dated send already exists in a half-built form: the wall sheet has a Today/Yesterday chip (`apps/web/src/map/WallSheet.tsx:998-1006`), and the server stores `effective_at = tappedAt`.
- It does not land in the right session. Sessions, You's pyramid, weeks, streaks and the feed all read `logged_at` (always the server's `now`), not `effective_at`. A send "for yesterday" lands in today's session.
- So K5's done-test ("last Tuesday's send lands in last Tuesday's session") fails today. The core fix is moving the readers to `effective_at` (§4 below). Adding the picker is the small part.

## 1. Shared schema

- `packages/shared/src/api.ts:360-371` `LogSendSchema`: `clientId` (uuid), `climbId`, `isFlash`, `isRepeat`, `tappedAt` (epoch ms, int >= 0), `geo` (nullable), `tries` (optional 0..999).
  - There is no date or `effective_at` field. `tappedAt` is the only time field. Its doc says "the server clamps future times to now". That is the only place a client picks a time.
  - `tappedAt` has no upper or lower bound in the schema. Bounds are enforced in `routes/log.ts` (§2).
- `api.ts:373-376` `LogRequestSchema`: `{gym, sends[1..LOG_MAX_SENDS]}`.
- `api.ts:385-386` `LOG_REASONS` / `LOG_REJECT_REASONS`: the reject reasons already include `set_ended_before_tap`.
- `api.ts:353-358` `GeoFixSchema`: lat, lng, accuracy only. A fix carries no timestamp, so the server can't tell a fresh fix from an old one.
- `api.ts:739` `TriesBodySchema`: `{delta, at?}`. The offline tries queue is the only other place a tap time travels.
- Everything that parses or builds a LogSend:
  - Server parse: `apps/worker/src/routes/log.ts:508` (`LogRequestSchema.safeParse`).
  - Client wire/build: `apps/web/src/log/queue.ts:48-57` (`wire()` copies fields explicitly, so a new field must be added there or it is silently dropped).
  - Client type: `queue.ts:8-16` `QueuedSend = LogSend & {gym, userId, geoPending, queuedAt}`.
  - Builders: `map/WallSheet.tsx:621-627` (`tappedAt: tappedAtFor(when, tappedAt)`), `climb/ClimbScreen.tsx:117-120` (always `Date.now()`, no date choice).
  - Hook: `log/useLogQueue.tsx:90` (`log(sends: Omit<LogSend,'geo'>[], fix)`), `:223` `logInner`, `:258` `log`.
  - Tests that build sends: `packages/shared/src/api.test.ts:133`, `apps/web/src/log/queue.test.ts:16`, `apps/worker/test/log.test.ts:134`, `apps/worker/test/scout.test.ts`.
- Offline timestamps: a queued send keeps `tappedAt` = the moment LOG was pressed (IndexedDB, `queue.ts`), plus `queuedAt`. It posts later with the same `tappedAt`, so an offline replay arrives with `tappedAt` far older than `now`. That is legitimate and must stay distinguishable from a deliberate back-date. `geo` is patched in later (`setGeo`, `GEO_WAIT_MS`), taken at tap time.

## 2. Worker `apps/worker/src/routes/log.ts`

- `now = Date.now()` at `:519`. The insert writes `logged_at = now` and `effective_at = effectiveAt` (`:272-275`, bind at `:354-356`).
- `effectiveAt = Math.min(s.tappedAt, now)` at `:291` (visit pre-pass) and `:307` (main loop). There is no lower clamp: a client can already send any past `tappedAt`.
- Rules, in order:
  - `:289-299` Visit pre-pass: a saveable send "proven at tap" (`provenAt`, `:285-286` = geo verified at gym AND `isOpenAt(effectiveAt)`) writes a visit row for `localDay(effectiveAt, gym.timezone)`.
  - `:310-313` Reject `set_ended_before_tap`: set ended or climb removed at or before `effectiveAt`. There is no check that `effectiveAt` is after the set's `started_at` (`db/schema.ts:72`). A climb can be logged for a day before it was set.
  - `:314-318` Reject `rate_limited` from the sends-per-hour cap (counts `logged_at > now - 1h`, `:264-268`). Correctly keyed on `logged_at`.
  - `:321` `isRepeat = s.isRepeat || scored.has(climb.id)`. `scored` = prior counting unique sends, with no date ordering (`:250-258`).
  - `:327-329` `sendDay = localDay(effectiveAt, gym.timezone)`; `visited = provenAtTap || hasVisit(day)`.
  - `:333-339` Reason precedence: `game_off` > `stale` > `old_set` > `outside_hours` > `unverified` > `ungraded` > `held`.
    - `stale` at `:334`: `effectiveAt < now - cfg.limits.maxBackdateHours*1h` OR `(!provenAtTap && sendDay !== today)`.
    - `maxBackdateHours` is 24 (`packages/engine/src/config.ts:31`), per-gym overridable via `config_json`.
  - `:342-343` `counts = reason === null || 'held'`; `hold_until = now + holdHours` only for `held` (outlier tier jump).
  - `:347-349` Tries frozen on the first non-repeat send: `max(client tries, SUM(climb_tries over all days))`; `isFlash = s.isFlash && !tries`.
  - `:360-366` XP once per climb per player (`SEND_XP_SQL` `:117`), paid for stale sends too (`log.test.ts:487-492`). `created_at = now`.
  - `:368-370` Placement window gets only counting, non-held, non-repeat sends.
  - `:404-421` One D1 batch, then `if (!game) return` at `:423`. With the game off the send is saved with `reason='game_off'`, `counts_for_territory=0`. There is no GymRoom call, capture XP, fresh progress or bounties.
  - `:425-501` Live state (game on only): `gymRoom.applyAscents(ledger)`, takes, capture XP, fresh-set bar, climb bounties. Only `countsForTerritory` entries feed these (`gym-room.ts:606`).
- Gym time zone: `gym.timezone` drives `localDay` (`visits.ts:31`, cached `Intl.DateTimeFormat('en-CA')`) and `isOpenAt` (`visits.ts:13`). There is no Date-picker-style "gym-local date to ms" helper on the server.
- Append-only trigger: only DELETE is blocked (`migrations/0002_ledger_guards.sql:11`, reworked in `0016_account_purge.sql:12-15` to allow a purged player). `ascents` UPDATE is allowed (the header of 0002 says so: `hold_until` clears by time). Nothing forbids past dates. The ledger is append-only for delete only.
- Loophole to close: a client that sends today's `geo` plus a past `tappedAt` within 24 h and an open hour is treated as proven at the tap (`provenAt` ignores how old the fix is). It takes territory and writes a visit for the past day. The web client avoids it by sending `fix=false` for yesterday (`WallSheet.tsx:626-628`), but the server doesn't enforce it.

## 3. Sessions

- `apps/worker/src/sessionGroups.ts:31-67` `groupSessions`: key `userId|slug|localDay(tz)(r.at)` at `:37, :54`. `r.at` is whatever the caller selects.
  - It groups by gym-local day, one session per (climber, gym, day). Per-gym tz comes from `gyms.timezone` in the row (`tz`). Not "24 h" like Kaya's.
  - `scored` (`:35`) = `counts=1 or reason='game_off'`, and the hold has expired.
- Every caller selects `a.logged_at AS at`, so a back-dated send groups by the day it was logged:
  - `routes/sessions.ts:43,47-48` (You; 84-day window, `a.logged_at > ? AND <= now`; the weekly bar chart at `:54-58` too).
  - `feed/sessions.ts:16` `SEND_COLUMNS` and `:21` `SEND_WHERE` (`logged_at` window), used by the feed.
  - `routes/sessionDetail.ts:58` (the session page; window `mid-1d .. mid+2d` on `logged_at`).
  - `routes/sessionPrivacy.ts:34-38` (`dayOf(r.logged_at)`, so toggling privacy for a back-dated day returns 404).
- Tried days (`triedDays.ts`, `climb_tries.day`) key on the tap's gym-local day (`routes/projects.ts:36-39`, `localDay(min(at, now), tz)`), so tries already honour a past `at`.

## 4. Other readers: `effective_at` vs `logged_at`

Use `effective_at` already (a past-dated send is placed correctly):
- `placement.ts:25-28` placement window; `grade.ts:21` consistent grade; `dna.ts:50` `MAX(effective_at)`; `bounties.ts:71`; `setter/reports.ts:281-294` (month and local day); `routes/fa.ts:31-33` and `routes/me.ts:261` (first ascent ordering); `routes/scout.ts:41`; `characters.ts:120,127`; `sets/fresh.ts:61`; `gym-room.ts:199-262` and `sets/lifecycle.ts:46-71` (territory ledger, counting only).
- Index `ascents_user_idx (user_id, effective_at)` already exists (`0000_init.sql:29`).

Use `logged_at` and would be WRONG for a past-dated send (they should read `effective_at`):
- `routes/progress.ts:23-26` -> `progress.ts:89` `progressOf`: the pyramid windows `d30`/`d90` (`:127`) and the week-run streak (`byWeek`, `:99-104`) and `sessionSends`. First-send-per-climb dedupe walks rows sorted by `at` (`:92-97`), so with `logged_at` a back-dated first send arriving after a later one becomes the "second".
- `routes/weeks.ts:17-20` -> `weeks.ts:23` `weeksOf`: weekly goal, sessions per week, `met`, hardest, flashes. It uses `localDay(r.tz, r.at)` per gym.
- `routes/sessions.ts`, `feed/sessions.ts`, `sessionDetail.ts`, `sessionPrivacy.ts` (§3).
- `routes/projects.ts:118,121` (sent date and first send ordering).
- `routes/climb.ts:157-159` (climb page "who sent it" list, ordered by `logged_at`), `routes/export.ts:24-29` (exports both columns, fine).

Keep on `logged_at` (they mean "when it arrived"; a back-dated send should not retrigger them):
- Hourly send cap (`log.ts:264`); inbox "X sent" items (`inbox/items.ts:98-109`); crew activity (`routes/crew.ts:249-252`, counting only anyway); feed suggestions (`feed/suggest.ts:26-41`); milestones (`feed/milestones.ts:46,171`; `:97` `sentAt`).
- Feed windows (`feed/sessions.ts:21`): decide. Recommended: group by `effective_at`, keep the window on `logged_at`. Then a back-dated send surfaces the session it belongs to, and a long-ago day doesn't flood the feed. Needs care: the card's `at` is `group.end`, so a revived old session may sort oddly. Simplest alternative: feed ignores sends where `effective_at` is on an earlier gym day than `logged_at` (`stale`/back-dated). Back-dated sends are never `counts_for_territory`, so with the game on they are already dropped by `SEND_WHERE`. They'd show only with the game off (`reason='game_off'`).

Net, a past-dated send changes: You sessions, session page, weeks/goal/streak, the pyramid (`d30`/`d90`/`all`), projects' sent date, hardest-send bests. Never: territory, takes, capture XP, fresh bar, bounties (not counting). Placement/`consistent` grade: not (only counting sends). XP: yes, once per climb (the same as a stale send today).

## 5. Web

- Wall sheet: `map/WallSheet.tsx`.
  - `:472` `const [when, setWhen] = useState<LogWhen>('today')`; `:998-1006` the "When" chip group (Today / Yesterday), `data-log-when-row`, with `CheckInStatus` beside it. A date picker goes here: replace the two chips with Today / Yesterday / "Pick a date".
  - `:549-631` `onLog`: `tappedAt = Date.now()` at `:564`; `canTake(checkIn, when, ...)` at `:566`, so the payoff never predicts territory for a past day; `tappedAtFor(when, tappedAt)` at `:625`; `when==='yesterday' ? false : fix` at `:628-629` (no position for a past day); `setWhen('today')` resets at `:613`.
- `log/checkIn.ts:83` `type LogWhen = 'today' | 'yesterday'`; `:93` `canTake`; `:97-102` `tappedAtFor` = device-local midnight minus 60 s.
  - Bug to fix: this uses the DEVICE's midnight, not the gym's. A phone in Pacific logging "yesterday" at Houston gets 01:59 Houston, which is today's session. Replace with a gym-local `YYYY-MM-DD` the server resolves.
  - `checkIn.test.ts:75-77` (canTake yesterday false), `:141-145` (tappedAtFor).
- Climb page: `climb/ClimbScreen.tsx:109-137` `onLog` (always `Date.now()`, no date choice; Log send `:157`, Flash `:162`). Add the same picker if K5 should cover it (the spec says "on the log").
- After-log screens:
  - Game on: `log/TickMoment.tsx:96` (`TickMoment`), mounted at `screens/Map.tsx:604`; it renders `<TagStep>` at `TickMoment.tsx:300`, then the Continue button at `:307`. `Payoff.tsx:54` is the map overlay shown before it (started at `Map.tsx:265-272`, `GymMap.tsx:1075`).
  - Game off: `log/TagOnly.tsx:12-27` (a panel with `TagStep` + Done), mounted at `Map.tsx:603` and `ClimbScreen.tsx:178`. `tagRunFor` (`TagOnly.tsx:8`) opens it for `synced` or `queued` outcomes only.
  - `log/TagStep.tsx` (300 lines): "What did it use?", one climb at a time, saves through `tagQueue` (offline-safe, PUT after the send is accepted; `tagQueue.ts:1-30`; server `routes/tags.ts`, 403 `no_send` keeps it queued).
  - A note step belongs after TagStep, as a sibling inside `TickMoment` (before `:307`) and inside `TagOnly` (before `:22`). Both take `run: TickRun` (`TickMoment.tsx:41`) with `scoutables[].clientId` and `outcome`. A note for a batch of sends needs a choice: one note per log (simplest), or one per climb.
- Notes storage: nothing exists for ascents or sessions.
  - `session_comments` (`migrations/0030_feed.sql:22`) is other people's public comments on a session, wrong for a private note.
  - `0015_safety.sql:18` `note` is on reports; `0035_setter.sql:51,77` on setter tables.
  - Options:
    - (a, recommended) nullable `ascents.note TEXT` plus `PUT /api/me/sends/:clientId/note` doing `UPDATE ascents SET note=? WHERE client_id=? AND user_id=?`. UPDATE is allowed on `ascents`; no new table; purge covers it; add to `routes/export.ts:24`. Offline: copy the `tagQueue` pattern (hold until the send is on the server, 403/404 `no_send` retry).
    - (b) `ascent_notes(ascent_id PK, user_id, body, updated_at)`; one more table to add to `purge.ts:20` and export.
  - Cap length (about 500 chars) in a shared `NoteBodySchema`. Owner-only reads (You session page, `sessionDetail.ts`). Don't surface in the feed without the moderation path (`moderation_holds`).
  - The note is "per send" (matches Kaya's per-ascent comment). Show it on the session page rows.
- Last migration is `0057_setter_hide_grades_rope.sql`, so the next is `0058`.

## 6. Tests that would change or be added

- Worker: `apps/worker/test/log.test.ts` (stale at `:319-320, :338-340, :413-425, :1029-1039`; "send before midnight, request after midnight" `:487-492`; `:405` future clamp). `scout.test.ts` and `characters.test.ts` build sends. Add: a past `day` sends lands at the right gym-local day; bounded past; before `started_at` rejects; geo ignored for a back-dated send; game-off back-date; offline replay with old `tappedAt` + `geo` still counts today (must not regress).
- Session readers switching to `effective_at`: their fixtures set `logged_at` and `effective_at` to the same `at` (`sessions-route.test.ts:55-57`, `progress-route.test.ts:52`, `weeks-route.test.ts:61`, `session-detail-route.test.ts:53`, `feed-route.test.ts:69,268`), so existing assertions keep passing. Add one case each where they differ (back-dated), plus `session-groups.test.ts`.
- Shared: `packages/shared/src/api.test.ts:133` (new field optional; limits).
- Web unit: `log/checkIn.test.ts:75-77,141-145` (replace `tappedAtFor`), `log/queue.test.ts` (`wire()` carries the new field), `log/tagQueue.test.ts` as the model for a note queue test, `TagOnly.test.tsx`.
- E2E: `apps/web/e2e/check-in.spec.ts:127-160` (Today/Yesterday chips: pressed state, no position for yesterday, reset to Today) and `:314` (when-row doesn't overflow at phone width; the picker must not break it). Also look at `log.spec.ts`, `log-anywhere.spec.ts`, `sessions.spec.ts`, `goal-streak.spec.ts` for chip/label changes (not seen using the chip).
- Remember test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` (`git checkout --` after).

## 7. Risks (what a past date breaks)

- Territory: safe if the server treats a past-day send as never proven. Today `provenAt` trusts any `geo` with the past `tappedAt` within 24 h while the gym was open, and writes a visit (`log.ts:285-299`). Must be closed for back-dated sends or it's a territory exploit.
- Holds: `held` needs `counts`, so a back-dated send never gets a `hold_until`. Outlier sends dated in the past are `stale`, not `held`. No change needed.
- First-try / flash (`sentBefore`, `log.ts:259, :347-349`): `tries = max(client, SUM(climb_tries all days))` includes tries from days AFTER the back-date, so a Tuesday send can read "sent on try 4" from tries counted today. Also `climb_tries` stops accepting tries once any send exists (`routes/projects.ts:30-31`, 409 `sent`), so tries counted after a back-dated send are blocked. Acceptable, but say so. A flash is forced off when any try exists (`:349`).
- `is_repeat` and ordering (`log.ts:321`): `scored` ignores dates and requires `counts`. Logging today's send first and last Tuesday's after makes Tuesday's a repeat (0 points, "repeat"), and the pyramid/FA read the order wrongly. Back-dated stale sends don't enter `scored`, so a second log of the same climb on another day is a second unique send (XP still once). Decide: the earliest-dated send per climb is the unique one. A cheap rule: for a past-day send with an existing unique send of the climb, force `isRepeat`.
- Set bounds: no check for `effectiveAt >= set.started_at` today, and a day after the set ended rejects. Climbs in archived sets aren't on the map, so "last Tuesday" only works for climbs still up now. Say so in the UI (the picker should clamp its earliest day to the set's start).
- Day boundaries: the server needs a gym-local date to ms (DST-safe). Midnight-minus-60 s on the device is wrong across time zones (§5). Pick a mid-day time (gym-local noon) inside the set's life, clamped so `localDay` is unchanged.
- XP/league: `xp_ledger.created_at = now`, so a back-dated send's XP lands in the current week's league, not last week's. Once per climb only, so low risk. Veks-based weekly stats read `created_at`.
- Streaks and weekly goal rewrite history: a back-dated send can fill a missed week and extend `currentRun`/`weekRun` retroactively. `weekly_goals` rows (`weeks.ts:21`) are fine, but expect streaks to change for existing players. A cap on how far back limits it.
- Feed noise and notifications: back-dated `game_off` sends could surface old sessions; the inbox uses `logged_at` (good). Crew activity counts only counting sends.
- `maxBackdateHours` (24) is for territory staleness, not a limit on how far back a record may go. Don't reuse it as the "how far back" cap.
- Offline replay vs back-date: both arrive with old `tappedAt`. They need different treatment (replay with its geo still counts; back-date doesn't). A separate field tells them apart.

## Recommended minimal design

- Wire: add one optional field to `LogSendSchema`: `day: string` (regex `^\d{4}-\d{2}-\d{2}$`), "the gym-local calendar day the climber says it happened". Absent = today's behaviour (offline replays unchanged). `tappedAt` keeps meaning "when LOG was pressed". Add it to `wire()` (`queue.ts:48`).
- Server (`routes/log.ts`), when `day` is present and not the gym's local today:
  - Validate: not in the future; `day >= today - 365` or the climb's set start day, whichever is later (window ~12 weeks matches You's 84-day window, `routes/sessions.ts:11`; boulder sets last at most 8 weeks, ropes 16). Reject with a new reject reason (e.g. `bad_day`) so the client can drop it. Add to `LOG_REJECT_REASONS` and check any exhaustive switch on it in web.
  - `effectiveAt` = gym-local noon of `day`, clamped into `[set.started_at, set.ended_at - 1]` with the same local day; if impossible, reject `set_ended_before_tap`.
  - Skip geo proof: `geoStatus='none'`, `geo_json=null`, no visit row, `provenAt=false`. The existing `stale` rule (`sendDay !== today && !provenAtTap`) already marks it `stale` (game on) or `game_off` (game off). It never counts, so it stays out of territory, takes, capture XP, fresh bar, bounties, placement and holds.
  - If the climb already has a unique send, force `isRepeat = true` (so history stays one-send-per-climb); XP stays once per climb.
  - Game off: no extra work. It saves with `reason='game_off'`, and sessions already treat `game_off` as scored (`sessionGroups.ts:35`).
  - Rate cap and dedupe unchanged (`logged_at`, `client_id`).
- Readers: switch `a.logged_at AS at` to `a.effective_at AS at` in `routes/sessions.ts:43,47-48`, `feed/sessions.ts:16,21` (window can stay `logged_at`; see §4), `routes/sessionDetail.ts:58`, `routes/sessionPrivacy.ts:34-38`, `routes/progress.ts:23-26`, `routes/weeks.ts:17-20`, `routes/projects.ts:118,121`, `routes/climb.ts:157-159`. Existing fixtures are unaffected (§6).
- Web: replace `LogWhen` and `tappedAtFor` with a date value (`'today' | 'YYYY-MM-DD'`); keep Today/Yesterday chips and add a "Pick a date" input (native `<input type="date">` with `max` = gym-local today, `min` = set start), confirm on past dates (as Kaya does). Send `day` (only when not today) and `fix=false` for it. Keep `canTake(..., when)` false for past. Same picker on `ClimbScreen`.
- Note: nullable `ascents.note` (migration `0058`), `NoteBodySchema` (max ~500), `PUT /api/me/sends/:clientId/note`, an offline note queue modelled on `tagQueue`, and a note field after `TagStep` in `TickMoment` and `TagOnly`. Show it on the owner's session page; export it; keep it out of the feed.
- Done-test: unit test posts a send with `day` = last Tuesday for a climb live since before then; `GET /api/me/sessions` returns a session with `day` = that Tuesday containing it; `/api/me/weeks` and `/api/me/progress` place it in that week; territory/layers unchanged.
