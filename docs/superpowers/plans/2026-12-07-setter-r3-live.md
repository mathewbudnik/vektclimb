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
3. `live/offlineQueue.ts` (IndexedDB, in-memory in tests): `sendOrQueue` for Done in the entry sheet (its spot and styles; the board has no separate style save any more) and a status change on a wall row. Replays in order on `online`; 409/403 on replay becomes "Couldn't send: {what} on {climb}. Someone changed it." with Open. `OfflineBar.tsx` in the shell. Claims, takes, releases, publish and plan saves never queue: offline they say "No connection. Claims need the server."
4. Climb editor: polls its climb every 10 s while visible and nothing is dirty; when the version moved and something is dirty, "Someone else changed this climb" with Load theirs / Keep editing.
5. Board: tapping your own chip opens the entry sheet directly, with Move left / Move right / Release inside it (style is already the chips there): tap chip, tap the wall, Done. Filters by setter and by colour (a context read by `SlotChip`, so the rope anchor board gets it without editing `ropes/`). Claiming on a day you're marked off asks first.
6. Assignment, tasks and calendar already refetch on focus (React Query's default, no `refetchOnWindowFocus: false` anywhere). No test pins it.
7. The bell's count rides on the day and due payloads (`unread`, optional in the shared schemas, agreed with the coordinating session), the inbox list and mark-read; it shows the newest of those. The day's rev carries the count (`~uN`), so a new notice ends the board's 204s; `PUT /day` compares plan revs without it. No read of its own and no extra polling. When the count rises, the screen's setter reads are read again.
8. The board keeps your own climbs (from its day read) and their walls for 12 h, and the entry sheet uses that copy when the read is paused for lack of a connection, so Done can be kept on the phone for a climb you never opened while online.

## Checks

Worker tests per event (who is and isn't told, one batch, push failure never fails the request), web unit tests for the queue and the bell, three typechecks, then the 390 px browser pass listed in the round 3 plan, screenshots in `docs/screenshots/setter-r3/live/`.

## Browser check (2026-12-07, local worker + Vite, two setters: Sam in the pane, Jo by curl)

All at 390 x 844 dark unless named. Screenshots in `docs/screenshots/setter-r3/live/`.

- 01: (earlier build, with the bell's own 30 s read, since removed) the bell on an idle Tasks screen rising. Now an idle Tasks or Calendar screen shows a new notice on focus or the next screen change.
- 17: Jo gives Sam a task while Sam is on the board: the next day poll returns 200 (rev `~u0` to `~u1`) and the bell shows 1 within 6 s; Mark all read holds 0 through later polls.
- 02: the inbox, newest first, unread dots, Push settings and Mark all read.
- 03: tapping the warning opens the board at Geo 20 (`#wall-sst-w4508`); unread drops by one.
- 04: setter filter (Jo): "1 of 6 climbs shown · Clear", the rest dimmed.
- 05, 06: own chip opens the entry sheet with Move left / Move right (greyed at the stretch end) / Release; Move left clears the neighbour warning; pin + Done marks it complete (three taps).
- 07: no connection: placing a pool climb says "No connection. Claims need the server."
- 08: no connection: Done on your own climb shows "Saved on this phone, not sent yet (1)"; back online it replays (PUT 200) and the bar goes.
- 09: a kept save whose climb someone else changed first comes back as "Couldn't send: Done on red V4 on Geo 20. Someone changed it." with Open and ✕; it is not forced.
- 10: climb editor, dirty form, someone else saves: "Someone else changed this climb." with Load theirs / Keep editing; Load theirs takes their status.
- 11: push settings: this browser blocks notifications, so the blocked line plus the iPhone steps; switching a kind off saves (PUT 200).
- 12: Mark all read clears the badge and the dots.
- Off-day: claiming while marked off asks "You're marked off this day. Claim anyway?"; No leaves the stretch open (the page's confirm was stubbed to record the text).
- 13: head setter releases Jo's stretch, then assigns it to Jo: Jo's inbox has "Sam released your stretch 2 on Geo 20 (Mon 7 Dec). Its climbs are back in the pool." and "Sam gave you stretch 2 on Geo 20 (Mon 7 Dec)"; Sam gets nothing.
- 14: notices at desktop width, light. 15: colour filter at 390, light.
- After the cache change: online, your own chip still reads its climb fresh and Done saves (PUT 200); someone else changing the climb while the sheet is open is still refused (PUT 409, "Someone else changed this climb. Here's the latest."), because the board never writes under an open sheet.
- 16: weak wifi (requests fail, browser still says online): the sheet opens from the kept copy, Done shows "Sending 1 saved change…", and the 15 s retry sends it once requests go through.
- 07 shows the earlier bar wording ("Done, status and style saves"); it now reads "Done and status changes", since styles only save with Done.
- Console: no errors on fresh loads; the only errors were the deliberate 502 (worker stopped) and 409 (refused replay), 401s from before sign-in, and one hot-reload error mid-edit.

How "no connection" was made: the pane has no network switch, and with the worker stopped Vite's proxy answers 502 (a server error, not a lost connection). So `navigator.onLine` was overridden and the `offline`/`online` events fired, and `fetch` to `/api/` rejected with `TypeError` while "offline", which is what a phone with no signal gets.

Not checked: a status change on a wall row going through the queue (same path as Done, unit-tested), the filter on a rope anchor board, dark at desktop width, a real push arriving (the pane blocks notifications; the worker side is covered by tests), push on an iPhone and the native APNs token (needs a device), IndexedDB surviving a reload while offline.

## Against Plastic and the crew's day (owner asked, 2026-12-07)

Checked against the Plastic audit (`docs/superpowers/specs/2026-12-06-plastic-audit.md`, only in commit cccc5d63, never merged to main), the setter audit (`2026-12-07-setter-audit.md`) and the owner's notes on the crew's day and turnover.

Plastic itself is untouched: no track B file reads from or writes to Plastic, and the sync is unchanged.

| Plastic does it, or the crew needs it | What track B does | Verdict |
|---|---|---|
| Live updates while several setters edit a wall (Plastic's `onClimbAdded/Updated/Deleted`) | Board poll every 4 s carries the bell's count; the climb editor re-reads every 10 s and offers Load theirs / Keep editing | Kept, by polling |
| Plastic lets two setters overwrite each other (complaint 2) | Offline saves are never forced; a refused one waits as "Couldn't send"; the board never refreshes a climb under an open sheet, so a mid-sheet change is still refused | Better than Plastic |
| Status saves on its own ("Status Saved") | Status changes and Done are kept on the phone with no signal and sent in order | Kept, works offline |
| Assignments: head setter hands out, or leaves a blank slate | Assigning a stretch tells the setter; self-claiming tells nobody | Kept |
| "Hide Completed" on a wall | Wall list has Hide finished; the board has a "Not done yet" filter beside setter and colour that dims finished climbs | Kept (fixed after this check) |
| Invite-only roles per gym | Notices go only to active staff of that gym; a removed setter gets nothing | Kept |
| Pending set, then publish | Plan changed, wall dropped, date moved, publish held up, wall live: each tells the setters on it | Added; Plastic tells setters nothing |
| Climbers told about new sets (Kaya) | Unchanged; setter notices are setters only | Kept |
| Browser only, no push, no offline (Plastic's phone weakness) | Bell, web push, iPhone steps, native token, offline queue | Added |
| Crew: people walk to the hold room without saying what they took | A neighbour or hand warning reaches the other setter as a notice and push | Added |
| Crew: red/green warnings for colour-blind climbers, both setters told | The other setter is told in words ("Your green V3 is next to Jo's red V4"); the picker was warned in the pool sheet before the pick | Kept |
| Crew: finish at the wall fast | Own chip, spot, Done: three taps, with move and release in the same sheet | Added (audit Should) |
| Days off on the schedule | Claiming on a day you're off asks first | Added (audit Should) |
| Plastic sends every climb edit live | A head setter editing or bulk-tagging a climb someone else holds in a pending set tells the holder what changed ("Sam edited your red V4 on Geo 20 (Mon 7 Dec): status"); new notice kind `edited`, its own push switch | Kept (fixed after this check; `climbs.ts` edited at the owner's request) |

Words: notices say "stretch", matching the board; the crew says "zone", and Plastic's "Zone 21" is a whole wall. Left as the app has it; the owner's call.
Setter names appear in notices ("Jo gave you a task"). The crew's wish to drop setter names is about climber-facing tags; notices are setters only.
On a gym still fed by Plastic the bell shows but nothing writes notices there.

Browser check of the two fixes (local stack, 390 px): Sam changed the status of Jo's red V4 and Jo's inbox got the `edited` notice with the board link (read through the API as Jo); on the board, "Not done yet" dims Sam's two finished climbs and shows "4 of 6 shown · Clear" (`18-board-not-done-yet-390-dark.jpg`, `19-board-not-done-yet-390-light.jpg`). Console clean while toggling. Not seen: the `edited` notice in Jo's bell in the browser, and the filter on a rope anchor board.

## After merging main (rounds 1–2, tracks A, M, C, T)

Browser check on the local stack at 390 px, dark, with Geo 20 made a rope wall whose set is 95 days old and Geo 21 a boulder wall planned the same day:
- Board: Geo 20's chip reads "13 weeks up, past the 12-week aim" (orange, not red: the 16-week limit counts); held and pool chips read 5.x; the chart keeps to the boulders on a mixed day; Geo 21 reads V grades (`20-merged-board-rope-wall-390-dark.jpg`, `21-merged-board-boulder-wall-390-dark.jpg`).
- What's due: the rope wall is "11 days over" in bold with an orange dot, the boulder walls red; wall names and set lines read in full (`22-merged-whats-due-rope-and-boulder-390-dark.jpg`). At 1280 px the full chips show.

Fixed during the check: the stretch chips on the board didn't get the wall's kind (a held route read V4); the What's due chip showed in full on phones beside its dot (`hidden` lost to the chip's own `inline-flex`), which squeezed the wall name out.
