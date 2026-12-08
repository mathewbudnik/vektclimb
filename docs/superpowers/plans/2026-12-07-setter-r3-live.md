# Setter round 3, track B: live and phone (task plan)

2026-12-07. Branch `claude/setter-r3-live-effb89`, cut from track R's tip (`claude/setter-r3-ropes-ed1e1a`, f827863). Scope, owned files and done criteria are the "Track B: live and phone" section of `docs/superpowers/plans/2026-12-07-setter-round3.md` (on `claude/setter-r2-done`). This file is how I build it.

## Worker

1. **Migration 0046** `setter_notify.sql`: `setter_notices` (id, gym_id, staff_id, kind, text, link, created_at, read_at; index on staff_id, read_at), `setter_push_subs` (user_id, endpoint or apns token, keys, created_at), `setter_push_prefs` (user_id, off_kinds_json).
2. **`notify.ts`**: builds notice INSERT statements, each guarded so it lands only when the event did (`INSERT … SELECT … WHERE <the event's effect is in the database>`), only for an active staff row of that gym, and never for the actor. These go in the same `db.batch` as the event. After the batch, `sendNotices` sends the new notices as pushes in `waitUntil`; a push failure is logged and dropped.
   - **Warnings that name you**: the board's checks run on the day before the action and on the day as it will be after (the slot moved, taken or restyled in memory), with `me` set to each person the new warning names, so each gets the text as the board would show it to them ("Sam's red V4 is next to your green V3: …"). Only neighbour and hand kinds (`same-colour-neighbour`, `family-neighbour`, `clash-neighbour`, `hand-repeat`, `hand-bunched`). `loadDay` is split so the check input can be reused.
   - Stretch assigned by a head setter; stretch or slot released by a head setter; task assigned (new or changed assignee); a wall you hold slots on went live (in `publishSet`'s last batch), its plan changed or dropped (`PUT /day`, `PUT /sets/:id` date move); a refused publish that names you.
   - Rope walls name anchors ("anchor 4") instead of stretches.
3. **`notices.ts`** routes: `GET /gyms/:slug/notices` (newest first, 50), `POST /gyms/:slug/notices/read` (all or ids), `GET /gyms/:slug/notices/unread`, `POST /push/subscribe`, `POST /push/unsubscribe`, `POST /push/native`, `GET|PUT /push/settings`.
4. **Unread on the day and due reads**: depends on the parent session's answer on the shared schemas (asked). Fallback: the count goes into the day's `rev` so a new notice moves it, and the bell reads its own count after a day or due read returns new data and on focus.
5. **A's leftovers in `day.ts`, `due.ts`, `reports.ts`**: not made here (A isn't merged). Listed in the report.

## Web

1. `apiLive.ts`: notices, unread, push settings, subscribe.
2. `live/Bell.tsx` + `NoticesSheet.tsx` in the shell's top bar; `PushSettings.tsx` (on/off per kind, iPhone steps: add to home screen first).
3. `live/offlineQueue.ts` (IndexedDB, in-memory in tests): `sendOrQueue` for Done in the entry sheet, a status change on a wall row, a style change on the board. Replays in order on `online`; 409/403 on replay becomes "Couldn't send: {what} on {climb}. Someone changed it." with Open. `OfflineBar.tsx` in the shell. Claims, takes, releases, publish and plan saves never queue: offline they say "No connection. Claims need the server."
4. Climb editor: polls its climb every 10 s while visible and nothing is dirty; when the version moved and something is dirty, "Someone else changed this climb" with Load theirs / Keep editing.
5. Board: tapping your own chip opens the entry sheet directly, with Move left / Move right / Release inside it (style is already the chips there): tap chip, tap the wall, Done. Filters by setter and by colour (a context read by `SlotChip`, so the rope anchor board gets it without editing `ropes/`). Claiming on a day you're marked off asks first.
6. Assignment, tasks and calendar already refetch on focus (React Query's default, no `refetchOnWindowFocus: false` anywhere); a test pins that.

## Checks

Worker tests per event (who is and isn't told, one batch, push failure never fails the request), web unit tests for the queue and the bell, three typechecks, then the 390 px browser pass listed in the round 3 plan, screenshots in `docs/screenshots/setter-r3/live/`.
