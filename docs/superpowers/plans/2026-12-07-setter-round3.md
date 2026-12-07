# Setter round 3: build what the audit found missing

2026-12-07. A plan for three sessions to run at the same time. Nothing here is built yet. Sources: the gap lists in `docs/superpowers/specs/2026-12-07-setter-audit.md` (including its "Closed since" section, so nothing already built is repeated) and "Still open" in `docs/overnight/2026-12-06-setter-round2-decisions.md`.

Each track is one session, one worktree, one branch, one PR. Each session starts by writing its own task-by-task plan (`docs/superpowers/plans/2026-12-0X-setter-r3-<track>.md`) from its section below, then builds it with the same loop round 2 used: one agent builds a task, another reviews it, a browser check at the end of every screen.

## What every track must follow

- **Base.** Round 2 is local only. Each track makes its own worktree and branches from the local branch `claude/setter-r2-done` (its tip, which is also the tip of `claude/setter-r2-1-due`; it holds this plan). Local branches are visible to every worktree of this repo, so no push is needed. If round 2 gets another commit, rebase onto it.
- **Merge order when the owner says go:** round 1 (PR #31) → round 2 → `setter-history-import` → tracks A, B, C in any order. Each track's PR targets the branch below it until those merge.
- **Migrations.** Round 2 ends at 0041. `setter-history-import` takes 0042. Track A takes **0043**, track B **0044**, track C **0045**. One migration file per track; if a track needs a second, it takes 0046 (A), 0047 (B), 0048 (C). Local only: no remote migration without the owner's yes.
- **Shared files: add, don't rearrange.** Five files are touched by every track. To keep merges trivial:
  - `apps/worker/src/setter/routes.ts`: each track adds exactly one import line and one `route('/', …)` line, at the end.
  - `apps/web/src/setter/routes.tsx`: each track adds its routes at the end of the list.
  - `apps/web/src/setter/SetterShell.tsx`: only the menu array changes; the entries each track adds are named in its section.
  - `packages/shared/src/setter.ts` and `apps/web/src/setter/api.ts`: **not edited.** Each track puts its schemas in its own shared file and its queries in its own api file (named below) and exports the shared file from `packages/shared/src/index.ts` with one line at the end.
- **Never** edit climber screens (`apps/web/src/` outside `setter/`) or game code (`apps/worker/src/` outside `setter/` and the files a track is given by name below). Track C has two named exceptions.
- **Hard rules from CLAUDE.md:** Plastic is read-only; no deploy, push, merge or remote migration without the owner's yes; commit locally; no secrets in the repo; UI copy plain and specific; VEKT look (plain pages, one indigo primary per screen, pill buttons, sentence-case headings).
- **Done means checked.** Every screen clicked through in a real browser at 390 px and at desktop width, light and dark, console clean, screenshots in `docs/screenshots/setter-r3/<track>/`. The local stack recipe is in `docs/overnight/2026-12-06-setter-round2-decisions.md` ("Trying it yourself"). Two setters need two browser contexts; opening the climber map in a setter context ends its session.
- **Tests.** Worker route tests on the in-memory D1 with `apps/worker/test/setter-fixture.ts`; pure helpers unit-tested; the three typechecks clean; existing suites stay green (142 shared, 1,334 worker, 966 web at the start of round 3).

---

## Track A: gym admin

**What it is for.** A head setter can run the gym's structure without a developer: add and retire walls, name and order them, change the gym's details, fix a set that went up by mistake, and manage people.

**Branch:** `claude/setter-r3-admin`. **Migration:** `0043_setter_admin.sql`.

### Scope

1. **Walls.**
   - *Rename:* a shown name per wall, stored as a new `setter_walls.label` (null = today's behaviour). `walls.name` is **not** changed: `packages/shared/src/wallNames.ts` and the Plastic sync key on it. Everything in the setter app that shows a wall name goes through one helper that prefers the label. The climber map keeps its own names in this round.
   - *Reorder:* drag or up/down on a list; writes `walls.display_order`.
   - *Retire:* a wall that has ever had climbs is never deleted (ascents and ledgers point at its climbs). Retiring sets a new `setter_walls.retired_at`; a retired wall leaves What's due, Plan, Calendar and Targets, and its current set is stripped and banked through the existing lifecycle after a confirm that names the climb count. It can be brought back.
   - *Delete:* only a wall with no sets ever (a mistake just made).
   - *Create:* name, kind (boulder), and its line: two or more taps on the gym's top-down drawing (a flat SVG of the gym in the gym-map frame, with the other walls' lines and the pads as backdrop; round 1's flat `WallDrawing` was replaced by `WallView3D`, so this is a new small component). The worker builds `polyline_json`, `label_at_json`, `iso_geometry_json` and `display_order` the way the existing import code does (read `tools/import-*.ts` and `apps/worker/src/plastic/place.ts` first; this is the riskiest item in the track). A created wall has no `source_id`, appears in the setter app at once and on the climber map when its first set is published. Only for gyms run in VEKT.
2. **Gym settings screen** (`/setter/$gym/settings`, admin): name, timezone (IANA list), address (new `setter_gyms.address`), default rotation (moves here from Targets; Targets keeps a link). Timezone and name write to `gyms`; the screen warns that a timezone change moves which day existing sets fall on.
3. **Delete a set that is already up.** Admin only, with a typed confirm. Current set: its climbs are stripped (`climbs.removed_at`, never row deletes), the live set is ended and banked, the setter set becomes past and is marked `deleted_at` (new column on `setter_sets`). Past set: marked `deleted_at` and hidden from the wall's past list and from Reports. A planned set is already deleted by dropping its wall from the plan; add a direct "Delete this plan" on the wall screen that does the same with the same taken-slot refusal.
4. **Users.** Change a person's role (setter ↔ admin) from the Users screen; the last admin can't demote themself.
5. **Small ones from the audit's Should list that live in the same files:** an "Add one climb" button on the wall screen (round 1's `POST /climbs` exists); bulk edit of status, colour, grade, setters and date for a selection as one atomic route (`POST /climbs/edit-many`, version-guarded like bulk tag, refusing colour and grade changes in a planned set).

### Files it owns

- New: `apps/worker/src/setter/admin.ts` (walls, gym settings, set delete, roles), `apps/worker/test/setter-admin-*.test.ts`, `packages/shared/src/setterAdmin.ts`, `apps/web/src/setter/apiAdmin.ts`, `apps/web/src/setter/admin/` (`WallsAdminScreen.tsx`, `NewWallScreen.tsx`, `GymSettingsScreen.tsx`, helpers and tests).
- Edits in existing files: `apps/web/src/setter/UsersScreen.tsx` (role control), `apps/web/src/setter/WallScreen.tsx` (Add one climb, Delete this plan, Delete this set, bulk edit entry: add controls only; track B also touches this file, see "Where tracks meet"), `apps/web/src/setter/TagSheet.tsx`'s sibling for bulk edit goes in `admin/BulkEditSheet.tsx`, `apps/worker/src/setter/climbs.ts` (the bulk edit route, appended), `apps/web/src/setter/api.ts` is not edited (the wall-name helper moves to `apiAdmin.ts` and `api.ts`'s `wallLabel` re-exports it: the one allowed line).
- Menu entries: under the admin group, "Walls" and "Gym settings".
- Must not touch: `board/`, `PlanScreen.tsx`, `ReportsScreen.tsx`, `CalendarScreen.tsx`, `TasksScreen.tsx`, anything under `apps/web/src/push/` or `apps/worker/src/push/`.

### Done looks like

- An admin adds a wall by tapping its line, plans a day on it, publishes, and the climber map shows it (this one check does open the climber map, in its own browser context).
- Renaming "Comp Wall 15" shows the new name on What's due, Plan, board, calendar, tasks and reports; the climber map is unchanged.
- Retiring a wall with climbs strips and banks it after the confirm; it leaves What's due and can be restored.
- Deleting a set that is up empties the wall on the climber map and keeps every `climbs` row.
- A setter (not admin) gets 403 on every route in `admin.ts` and sees none of its controls.
- Worker tests cover each route, the role checks, cross-gym ids, and "never deletes a `climbs` row".

### Browser check at 390 px

Walls list with reorder, the new-wall tap screen (taps land where tapped; the line is readable on a phone), the gym settings form, the typed confirm for deleting a set, the role control. Then desktop, then dark.

---

## Track B: live and phone

**What it is for.** The crew's real problem is people not telling each other things. Round 2 only tells you if the board is open. This track tells the setter who needs to know, keeps every screen current, and lets a setter keep working at the wall when the signal drops.

**Branch:** `claude/setter-r3-live`. **Migration:** `0044_setter_notify.sql`.

### Scope

1. **A setter inbox** (works everywhere, no permission needed): a `setter_notices` table (`id`, `gym_id`, `staff_id`, `kind`, `text`, `link`, `created_at`, `read_at`) and a bell in the setter shell with an unread count; opening it lists notices newest first, each a link to the board, wall or task. Notices are written in the same batch as the event that causes them:
   - a warning that names you: a neighbour or hand warning that is new after someone else's action (the other setter's take or move), with its text;
   - a stretch assigned to you by a head setter;
   - a slot or stretch of yours released by a head setter;
   - a task assigned to you;
   - a wall you hold slots on went live, or its plan was changed or dropped;
   - a refused publish that names you as holding unfinished climbs.
   Nobody is notified of their own action. The bell's count rides on reads the app already makes (add `unread` to the day and due payloads), so no new polling.
2. **Push for setters.** The repo already sends web push and APNs to climbers (`apps/worker/src/push/webpush.ts`, `apns.ts`, tokens keyed by player). Setters are accounts without a player, so add `setter_push_subs` keyed by `user_id` (web push subscription JSON; APNs token for the iOS shell) and send each notice above as a push when the setter has turned it on. A settings sheet behind the bell: on/off per kind, and the plain steps for an iPhone (web push needs the app added to the home screen; say so). Reuse the existing senders by exporting what they need; change nothing in how climber pushes work. Read `apps/web/src/push/` and `apps/worker/src/push/` first.
3. **Every screen stays current.** The full climb editor refetches on its climb's version (poll every 10 s while visible and no field is dirty; when the version moved and a field is dirty, show "Someone else changed this climb" with Load theirs / Keep editing, never a silent overwrite). The assignment, tasks and calendar screens refetch on focus.
4. **Offline at the wall.** Saves that a setter makes alone at the wall are queued when the request can't reach the server: Done in the entry sheet, a status change on a wall row, a style change. The queue lives in IndexedDB, shows "Saved on this phone, not sent yet (2)" in the shell, and replays in order when the connection returns. A replayed save that meets 409 `stale` or 403 is not forced: it is shown as "Couldn't send: {what} on {climb}. Someone changed it." with Open. Claims, takes, releases, publish and plan saves are **never** queued: offline they say "No connection. Claims need the server." because the whole point of a claim is that the server decides.
5. **Small ones from the audit that live in the board:** tapping your own chip opens the entry sheet directly (move, release and style become controls inside it), cutting a finish to three taps; filter the board by setter and by colour; claiming on a day you are marked off asks first ("You're marked off this day. Claim anyway?").

### Files it owns

- New: `apps/worker/src/setter/notify.ts` (writing notices, deciding who is told, sending pushes), `apps/worker/src/setter/notices.ts` (routes: list, mark read, subscribe, settings), `apps/worker/test/setter-notify-*.test.ts`, `packages/shared/src/setterLive.ts`, `apps/web/src/setter/apiLive.ts`, `apps/web/src/setter/live/` (`Bell.tsx`, `NoticesSheet.tsx`, `PushSettings.tsx`, `offlineQueue.ts`, `OfflineBar.tsx`, tests).
- Edits in existing files: `apps/worker/src/setter/claims.ts`, `tasks.ts`, `sets.ts`, `publish.ts`, `day.ts` (one call to `notify` beside each event, and `unread` on the payloads); `apps/worker/src/push/webpush.ts` and `apns.ts` (export what the setter sender needs; no behaviour change, and say so in the PR); `apps/web/src/setter/SetterShell.tsx` (the bell and the offline bar); `apps/web/src/setter/board/*` and `BoardScreen.tsx` (chip tap, filters, off-day prompt); `apps/web/src/setter/EntrySheet.tsx`, `ClimbScreen.tsx` (refresh and queue); `apps/web/src/setter/WallScreen.tsx` (queue for the status change only).
- No menu entries; the bell sits in the shell's top bar.
- Must not touch: `admin/`, `PlanScreen.tsx` beyond reading, `ReportsScreen.tsx`, the count grid, Targets, Colours.

### Done looks like

- Two setters, two contexts: A takes a red beside B's green. B, sitting on the Tasks screen, sees the bell count rise within one refresh and reads "Sam's red V4 is next to your green V3: hard to tell apart"; tapping it opens the board at that wall.
- With push allowed in a desktop browser, the same event arrives as a system notification with the board closed.
- A head setter assigns a task and a stretch: the assignee gets one notice for each.
- Airplane mode (Playwright `context.setOffline(true)`): Done on a held slot shows "Saved on this phone, not sent yet (1)"; back online it sends and the board shows the tick. A queued save against a climb someone else changed surfaces as "Couldn't send" and nothing is overwritten. A claim offline is refused with the connection line.
- Worker tests: who is and isn't told for each event (never the actor; only staff of that gym; a removed setter gets nothing), a notice and its event land in one batch, a push failure never fails the request.

### Browser check at 390 px

The bell and notices sheet, the push settings sheet with the iPhone steps, the offline bar in each state, the "someone else changed this climb" choice on the climb editor, the three-tap finish from a chip, the board filters. Then desktop, then dark. On a real iPhone (owner): push after adding to the home screen. Say plainly what could only be checked on desktop.

---

## Track C: climber-facing and data

**What it is for.** What Plastic gives a gym beyond the setting day: cards on the wall, feedback read by the setters who set the climb, files a manager can take away, and control over what climbers see.

**Branch:** `claude/setter-r3-data`. **Migration:** `0045_setter_climber_view.sql`.

### Scope

1. **Printable climb cards with a VEKT QR.** From a wall's current or planned set: choose climbs, a layout (wide, narrow, small) and toggles (colour name, grade, gem, setters, date set, style). The QR opens that climb on VEKT (`/c/<live climb id>` if the climber app has such a route; read `apps/web/src/router.tsx` and use the existing deep link to a wall's climb; if there is none, link to the gym map with the wall selected and note it). Print through the browser (`@media print`, A4 and Letter, cut marks); no PDF library. A QR generator dependency is allowed (one small, no-network library; name it in the PR).
2. **Feedback on my climbs.** VEKT has no free-text comment or star rating on a climb today, so this view shows what climbers already give: per live climb, sends and tries, the climbers' grade against the set grade, the styles climbers tagged against the setter's tags, and reactions on sends of it. A "Mine" filter for the signed-in setter, and a head setter sees everyone's. No climber names. (A real comment card on a climb is a climber-side feature and is on the owner's list below.)
3. **CSV exports.** One export screen: setting data between two dates (one row per climb: wall, colour, grade, setters, style, date set, date stripped, status), and a CSV of each report tab as it is currently filtered. Streamed from the worker with `Content-Disposition`; admin and setter roles may both export; no climber ids in any file.
4. **Engagement report** (a fourth tab in Reports): the last 12 months from VEKT's own tables: active climbers, visits or sessions, sends and tries per month, sends by grade, and the share of live climbs nobody has tried. Read the real tables first (`ascents`, `climb_tries`, `visits`, session tables); counts only.
5. **What climbers see.** Two gym settings: hide grades on new sets for N days (0 = off, or always), and hide setter names. Stored on `setter_gyms` (`hide_grades_days`, `hide_setters`). **Two named exceptions to "never edit climber code":** the map's climb read in the worker (find the one place the climb DTO's grade label is produced and blank it while a set is inside its hidden window) and nothing else; setter names are not shown to climbers today, so `hide_setters` is stored and respected by the cards and by any future climber surface. Say exactly which climber-side file changed and add a worker test for the hidden window.
6. **Small ones from the audit:** the Setters report gains walls set, average climbs per set, and most-set colour; a climb row in Reports links to its climb editor; a per-wall and per-setter roll-up on the Climbs tab.

### Reports and the history import: who builds what

`setter-history-import` brings Plastic's past sets and setters into VEKT (its own tables, `apps/worker/src/setter/history/*`, `analytics.ts`, `Analytics*.tsx`). To keep Reports from being built twice:

- **Reports stays the one place.** Track C owns `apps/worker/src/setter/reports.ts`, `ReportsScreen.tsx` and its tabs: Setters, Spread, Climbs, Engagement, Feedback.
- **History import owns the past.** Anything computed from imported Plastic sets (per-setter totals over years, most-set grade, average setters per set) is the history session's, shown as one more tab, "History", that it adds to `ReportsScreen.tsx` with a single line importing its own component. Track C does not compute over history tables, and the history session does not rebuild the tabs above.
- **Range.** Track C's Setters tab only counts climbs set in VEKT. When history lands, the History tab covers everything before the gym moved to VEKT; neither double-counts because the import marks its rows with `plastic_id`.
- The two sessions should exchange one message before either edits `ReportsScreen.tsx`.

### Files it owns

- New: `apps/worker/src/setter/exports.ts`, `apps/worker/src/setter/feedback.ts`, `apps/worker/src/setter/climberView.ts`, `apps/worker/test/setter-data-*.test.ts`, `packages/shared/src/setterData.ts`, `apps/web/src/setter/apiData.ts`, `apps/web/src/setter/data/` (`CardsScreen.tsx`, `cards.css` or print classes, `ExportScreen.tsx`, `FeedbackTab.tsx`, `EngagementTab.tsx`, `ClimberViewSettings.tsx`, tests).
- Edits in existing files: `apps/worker/src/setter/reports.ts` and `apps/web/src/setter/ReportsScreen.tsx`, `reports.ts` (new tabs and columns); the one climber-side read named in item 5.
- Menu entries: "Cards" and "Export" for everyone; "What climbers see" under the admin group.
- Must not touch: `board/`, `admin/`, `live/`, `WallScreen.tsx` (the Cards screen links from the menu and takes a wall as a parameter, so no button is added to the wall screen in this round), anything under `push/`.

### Done looks like

- Cards for a wall print on one A4 page per the chosen layout in Chrome's print preview, each QR opens the right place, and colour is named in text on every card.
- Feedback shows a climb the climbers graded harder than set, with their styles, and "Mine" narrows to the signed-in setter.
- The setting-data CSV opens in a spreadsheet with one header row and the right number of rows for the range; a report CSV matches the rows on screen.
- With "hide grades for 7 days" on, a set published today shows no grade on the climber map and shows it on day 8 (worker test with a moved clock; one look at the climber map in its own context).
- No file or screen in this track contains a climber's name or id.

### Browser check at 390 px

The cards chooser and its print preview (screenshot the preview at A4), the export screen, the Feedback and Engagement tabs with their tables scrolling inside themselves, the "What climbers see" settings. Then desktop, then dark.

---

## Where tracks meet

- **`WallScreen.tsx`** is edited by A (set and climb controls) and B (queueing the status change). A adds controls in the header and the selection bar; B only wraps the existing status save. If both are in flight, B rebases on A.
- **`SetterShell.tsx`**: A and C add menu entries, B adds the bell and the offline bar. Different parts of the file.
- **Gym settings**: A builds the settings screen; C's "What climbers see" is its own screen with its own route, linked from A's screen once both exist (a one-line follow-up for whichever lands second).
- **Wall names**: once A lands, B and C show wall names through A's helper. Until then they use `wallLabel` from `api.ts` as today; A keeps that export working.
- **Notices for new events**: if A or C adds an event worth telling people about (a wall retired, cards printed), that is a follow-up after B lands, not part of A or C.

## Blocked on the owner (not in any track)

- **Photos and video of climbs and sets.** Needs object storage. R2 is parked (the beta-video work is merged but hidden for the same reason). When R2 is turned on, this is a small track of its own: upload from the entry sheet, show on the wall list and cards.
- **The turnover quota.** The app shows how many walls are over their rotation. A quota number needs Momentum's definition: walls or climbs, per week or per month, per gym or per wall type, and whether slow walls (top-out, speed, training) count.
- **Rope walls for Katy.** Anchors, lead and top-rope, strip by anchor, rope grades. Its own design round: the board's stretches don't map onto anchors.
- **A comment card and rating from climbers.** Track C shows what climbers already give. Letting a climber leave a comment or stars on a climb is a climber-app feature, owned by the climber side.
- **A wall drawing tool and editing the gym map.** Track A adds a wall by tapping its line. Tracing shapes, pads and 3D parts in the app stays a developer job for now.
- **Going live.** Switching Silver Street off Plastic (`run_by_vekt`) stops Plastic updates for that gym and needs the remote migrations 0035 to 0045. Only on the owner's yes.

## Not in round 3 (later, by choice)

Setter tag groups beyond VEKT's 18 skills and custom tags; a viewer role; projected gym spread after a reset on the plan; recurring tasks and comments on calendar days; "last chance to climb" messages; automated monthly report emails; public map embed; gym info menu and news; challenges; a socket-based board (only if 4-second refresh proves too slow in real use); Google and Apple sign-in on the setter page.
