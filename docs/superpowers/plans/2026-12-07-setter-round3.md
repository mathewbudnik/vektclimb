# Setter round 3: build what the audit found missing, plus ropes, age colours and media

2026-12-07, revised the same day after the owner's answer on the blocked list ("Round 3 for ropes, match the colours Plastic has for time elapsed since set, turn on R2 for now"). A plan only: nothing here is built yet. Sources: the gap lists in `docs/superpowers/specs/2026-12-07-setter-audit.md` (including its "Closed since" section, so nothing already built is repeated), "Still open" in `docs/overnight/2026-12-06-setter-round2-decisions.md`, and the Plastic audit and map docs on `claude/setter-backend-ae44b1`.

## Five tracks, three at a time

The owner allows three sessions at once. The work is five tracks, so it runs in two waves. The split is by which files a track has to change, so that tracks running together don't meet.

| Wave | Track | Branch | Migration | Starts |
|---|---|---|---|---|
| 1 | **A. Gym admin and age colours** | `claude/setter-r3-admin` | 0043 (spare 0048) | now |
| 1 | **R. Ropes** | `claude/setter-r3-ropes` | 0044 (spare 0049) | now |
| 1 | **M. Photos and video** | `claude/setter-r3-media` | 0045 (spare 0050) | now |
| 2 | **B. Live and phone** | `claude/setter-r3-live` | 0046 (spare 0051) | when R lands (both rework the board and the entry sheet) |
| 2 | **C. Climber-facing and data** | `claude/setter-r3-data` | 0047 (spare 0052) | when A or M lands, whichever is first (cards show photos; exports and reports show rope grades once R is in) |

Why this order: the owner asked for ropes, age colours and media by name, so they go first. Ropes changes how the plan, the board and the climb editor treat a climb, which are the same files track B has to touch, so B waits for it. Track C is mostly new screens and can start as soon as a seat is free.

Each track is one session, one worktree, one branch, one PR. Each session starts by writing its own task-by-task plan (`docs/superpowers/plans/2026-12-0X-setter-r3-<track>.md`) from its section below, then builds it with the loop round 2 used: one agent builds a task, another reviews it, a browser check at the end of every screen.

## What every track must follow

- **Base.** Round 2 is local only. Each track makes its own worktree and branches from the local branch `claude/setter-r2-done` (its tip, which is also the tip of `claude/setter-r2-1-due`; it holds this plan). Local branches are visible to every worktree of this repo, so no push is needed. A wave 2 track branches from the wave 1 track it waited for, so it starts with that work in place.
- **Step 0, once, before any track branches: seams.** Three screens are touched by several tracks: `WallScreen.tsx`, `EntrySheet.tsx` and `ClimbScreen.tsx`. Before wave 1 starts, this session makes one small commit on `claude/setter-r2-done` that changes no behaviour and adds named places for each track to fill: in `WallScreen.tsx` a header-actions slot, a selection-bar slot and a row-extras slot; in `EntrySheet.tsx` and `ClimbScreen.tsx` a media slot and a route-fields slot. Each slot renders a component from a track's own folder (`admin/`, `ropes/`, `media/`, `live/`) that starts as an empty stub. After that, a track fills its own stub and does not edit the three screens' bodies, except where its section says so. The seams commit needs the owner's go-ahead like any other build step; it is about an hour.
- **Merge order when the owner says go:** round 1 (PR #31) → round 2 → `setter-history-import` → wave 1 tracks in any order → wave 2. Each PR targets the branch below it until those merge.
- **Migrations.** Round 2 ends at 0041. `setter-history-import` takes 0042. Then one file per track, numbers in the table above; a track that needs a second file takes its spare. Local only: no remote migration without the owner's yes.
- **Shared files: add, don't rearrange.**
  - `apps/worker/src/setter/routes.ts`: each track adds exactly one import line and one `route('/', …)` line, at the end.
  - `apps/web/src/setter/routes.tsx`: each track adds its routes at the end of the list.
  - `apps/web/src/setter/SetterShell.tsx`: only the menu array changes (track B also adds the bell); the entries each track adds are named in its section.
  - `packages/shared/src/setter.ts` and `apps/web/src/setter/api.ts`: **not edited**, with one exception given to track R below. Each track puts its schemas in its own shared file and its queries in its own api file (named in its section) and exports the shared file from `packages/shared/src/index.ts` with one line at the end.
- **Never** edit climber screens (`apps/web/src/` outside `setter/`) or game code (`apps/worker/src/` outside `setter/` and the files a track is given by name). Tracks R and C have named exceptions.
- **Hard rules from CLAUDE.md:** Plastic is read-only; no deploy, push, merge or remote migration without the owner's yes; commit locally; no secrets in the repo; UI copy plain and specific; VEKT look (plain pages, one indigo primary per screen, pill buttons, sentence-case headings).
- **Done means checked.** Every screen clicked through in a real browser at 390 px and at desktop width, light and dark, console clean, screenshots in `docs/screenshots/setter-r3/<track>/`. The local stack recipe is in `docs/overnight/2026-12-06-setter-round2-decisions.md` ("Trying it yourself"). Two setters need two browser contexts; opening the climber map in a setter context ends its session.
- **Tests.** Worker route tests on the in-memory D1 with `apps/worker/test/setter-fixture.ts`; pure helpers unit-tested; the three typechecks clean; existing suites stay green (142 shared, 1,334 worker, 966 web at the start of round 3).

---

## Track A: gym admin and age colours (wave 1)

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
5. **Age colours: how long a set has been up, in Plastic's colours.**
   - **The colours and thresholds are not recorded.** The Plastic audit and map docs only say that each climb type has a "staleness threshold in weeks" and that walls past it "show a warning" (audit §5 "Staleness", the Gym row of the data model, map doc Settings → Gym). No colour values, no number of steps and no thresholds are written down anywhere in the repo. They must not be guessed.
   - **First task of this track: get them.** Read them from the same source the audit used (the public web-app code at `set.plastick.rocks`: colour values and the comparisons around the staleness threshold; reading it sends nothing to Plastic and writes nothing), or from a screenshot of Plastic's wall list that the owner supplies. Record what was found, with its source, in a short note `docs/superpowers/specs/2026-12-0X-plastic-age-colours.md`: each step's colour (hex), what it is measured against (the climb type's threshold or fixed weeks), and where Plastic shows it. If neither source gives exact values, stop this item and ask the owner; build the rest of the track meanwhile.
   - **Then build one helper**, `ageTone(ageDays, rotationWeeks)` in the track's shared file, returning Plastic's step and colour, with the colours as named tokens that work in light and dark. One open point for the owner once the values are known: Plastic measures against one threshold per climb type; VEKT has a rotation per wall. The plan is to measure each wall against its own rotation, so a slow wall (top-out) isn't permanently red.
   - **Where it shows:** the What's due list (an age chip on each row, replacing today's three-tone label colour), the wall screen's set header, each wall heading on the board, the calendar's due marks, and the Walls admin list from item 1. The setter tool has no gym-wide map yet (it is on the "later" list); when it gets one, walls are tinted with the same helper. The climber map is not changed in this round: whether climbers see set age is the owner's call.
   - Colour is never the only signal: every chip carries the age in words ("5 weeks up").
6. **Small ones from the audit's Should list that live in the same files:** an "Add one climb" button on the wall screen (round 1's `POST /climbs` exists); bulk edit of status, colour, grade, setters and date for a selection as one atomic route (`POST /climbs/edit-many`, version-guarded like bulk tag, refusing colour and grade changes in a planned set).

### Files it owns

- New: `apps/worker/src/setter/admin.ts` (walls, gym settings, set delete, roles), `apps/worker/test/setter-admin-*.test.ts`, `packages/shared/src/setterAdmin.ts`, `apps/web/src/setter/apiAdmin.ts`, `apps/web/src/setter/admin/` (`WallsAdminScreen.tsx`, `NewWallScreen.tsx`, `GymSettingsScreen.tsx`, helpers and tests).
- Edits in existing files: `apps/web/src/setter/UsersScreen.tsx` (role control); `apps/web/src/setter/GymScreen.tsx` (age chips on What's due rows; the default-rotation hint), `apps/web/src/setter/CalendarScreen.tsx` and `board/WallBoard.tsx` (one age chip each, in the heading); the wall screen's controls (Add one climb, Delete this plan, Delete this set, bulk edit entry, the age chip) go in `admin/WallHeaderActions.tsx` and `admin/WallSelectionActions.tsx`, the stubs Step 0 made, so `WallScreen.tsx` itself is not edited; `apps/web/src/setter/TagSheet.tsx`'s sibling for bulk edit goes in `admin/BulkEditSheet.tsx`, `apps/worker/src/setter/climbs.ts` (the bulk edit route, appended), `apps/web/src/setter/api.ts` is not edited (the wall-name helper moves to `apiAdmin.ts` and `api.ts`'s `wallLabel` re-exports it: the one allowed line).
- Menu entries: under the admin group, "Walls" and "Gym settings".
- Must not touch: `board/` beyond the one heading chip, `PlanScreen.tsx`, `ReportsScreen.tsx`, `TasksScreen.tsx`, `EntrySheet.tsx`, `ClimbScreen.tsx`, anything under `ropes/`, `media/`, `apps/web/src/push/` or `apps/worker/src/push/`.

### Done looks like

- An admin adds a wall by tapping its line, plans a day on it, publishes, and the climber map shows it (this one check does open the climber map, in its own browser context).
- Renaming "Comp Wall 15" shows the new name on What's due, Plan, board, calendar, tasks and reports; the climber map is unchanged.
- Retiring a wall with climbs strips and banks it after the confirm; it leaves What's due and can be restored.
- Deleting a set that is up empties the wall on the climber map and keeps every `climbs` row.
- Age chips show Plastic's recorded colours at the recorded thresholds on What's due, the wall screen, the board and the calendar, in light and dark, each with the age in words. The note with the values and their source is committed.
- A setter (not admin) gets 403 on every route in `admin.ts` and sees none of its controls.
- Worker tests cover each route, the role checks, cross-gym ids, and "never deletes a `climbs` row".

### Browser check at 390 px

Walls list with reorder, the new-wall tap screen (taps land where tapped; the line is readable on a phone), the gym settings form, the typed confirm for deleting a set, the role control, and What's due with age chips across the range from just set to long overdue (seed set dates locally to show every step). Then desktop, then dark.

---

## Track R: ropes (wave 1)

**What it is for.** Momentum Katy has rope walls. Round 2 is built around boulders: a stretch of four, V grades, a spot on the floor plan. This track makes the setter tool work on a rope wall, anchor by anchor, without changing how boulder walls behave.

**Branch:** `claude/setter-r3-ropes`. **Migration:** `0044_setter_ropes.sql`.

**Read first.** What the Plastic audit lists for ropes (and nothing more is known): climb types bouldering (1) and routes (2), each with its own staleness threshold; a wall has an **anchor range** (start..end) and a climb type; a climb has an **anchor** number and a **lead-only** flag; the wall list has an anchor column and a "Lead / TR only" filter; strip **by anchors** (`stripByAnchors`: "every climb on anchors 4 to 6"); grading systems (US, French, UIAA) for routes. Also read how the Plastic sync already stores Katy's routes in the game tables (`apps/worker/src/plastic/toSnapshot.ts`, `place.ts`: the grade label and `grade_numeric` for a 5.x grade, where a route's pin goes) and how the climber app treats `Discipline = 'boulder' | 'rope'` (`packages/shared/src/gyms.ts`), so what the setter tool publishes for a route matches what the sync writes today. The owner is a setter at Momentum: ask them how a rope reset is actually run (who takes which anchors, how many routes per anchor, how lead and top-rope are decided) before fixing the design; the points below are the plan's starting assumptions and are marked as such.

### Scope

1. **A rope wall.** `setter_walls.kind` (`boulder` | `rope`, default from `walls.kind`), `anchor_start` and `anchor_end`. Set on the Walls admin screen if track A has landed, otherwise on a small settings sheet this track adds to the wall screen's header slot.
2. **Rope grades.** A grade scale per kind: boulders keep V0 to V17; routes use the US scale the sync already produces for Katy (5.5 … 5.14 with letters; take the exact list and its numeric order from the sync's own parsing, not from memory). Stored as the same integer column with the wall's kind deciding the label. **The one allowed edit to `packages/shared/src/setter.ts`:** `gradeLabelOf` gains a kind argument and every existing caller passes `'boulder'` (a mechanical change, done first, reviewed on its own, so other tracks can rebase early). Colours' grade ranges, the count grid's columns, targets and reports all label by kind.
3. **Anchors on climbs.** `setter_climbs.anchor` (integer, null for boulders) and `lead_only` (0/1). The climb editor and entry sheet show both for a rope wall (through the route-fields slot from Step 0). Spot on the wall: a route's place is its anchor; its pin is derived from the anchor's position along the wall's line (anchors spread evenly from `anchor_start` to `anchor_end` unless the sync's data gives real positions), so tapping the 3D view is not needed for routes.
4. **Planning a rope wall.** Assumption to confirm with the owner: a rope reset is planned per anchor, a few routes on each (different colours, a spread of grades), and a setter takes whole anchors. So on the plan screen a rope wall's grid is the same colour × grade counts, and on the board a rope wall shows **anchors** left to right where a boulder wall shows stretches: a setter claims an anchor, then takes routes from the pool onto it. In the data this reuses round 2's stretch rows and claim rules unchanged (`stretch` = the anchor's index, `pos` = the route's place on that anchor, `stretch_size` = routes per anchor for that wall), so the server's one-holder guarantees carry over as they are.
5. **Checks for ropes** (`setterChecks` gains a kind per wall; boulder behaviour and its tests don't change): routes on one anchor must all be different colours (this one is close to a hard rule on a rope: two same-colour routes on one line can't be told apart, so it is the first warning listed); neighbouring anchors follow the same colour rules as neighbouring boulders (same colour, hard to tell apart, same family, black exempt); a duplicate is the same colour and grade on the same wall; the hand checks apply per anchor (repeated grade; a spread across the anchor's routes); lead-only routes are not counted against top-rope spread targets if the owner says they are planned separately (ask).
6. **Strip by anchor** on the wall screen: pick anchors, strip every route on them (same guard rules as strip by colour), and the "Lead / TR only" filter and an anchor column on the wall list.
7. **Rotation for ropes.** A gym-level default rotation per kind (`setter_gyms.stale_weeks_rope`), since rope walls turn over more slowly; each wall can still have its own.
8. **Publishing a rope set** writes the game tables the way the sync does for Katy today (grade label, numeric, pin, colours), so the climber app shows it without climber-side changes. **Named exception to "never edit game code": none expected.** If the sync's rope handling can't be matched from the setter side without a change outside `setter/`, stop and report it rather than edit.

### Files it owns

- New: `apps/worker/src/setter/ropes.ts` (wall kind and anchors, strip by anchor, kind-aware helpers), `apps/worker/test/setter-ropes-*.test.ts`, `packages/shared/src/setterRopes.ts` (grade scales, anchor helpers), `apps/web/src/setter/apiRopes.ts`, `apps/web/src/setter/ropes/` (`RouteFields.tsx` for the Step 0 slots, `AnchorBoard.tsx`, `AnchorPicker.tsx`, `StripByAnchor.tsx`, tests).
- Edits in existing files (this track is the one allowed to change the core flow, which is why track B waits for it): `packages/shared/src/setterChecks.ts` and its tests (kind per wall, the per-anchor rules); `packages/shared/src/setter.ts` (`gradeLabelOf` only); `apps/worker/src/setter/day.ts`, `claims.ts`, `publish.ts`, `strip.ts`, `due.ts`, `reports.ts` (kind-aware labels and the anchor fields; no change to claim logic); `apps/web/src/setter/board/*` (a rope wall renders `AnchorBoard`), `CountGrid.tsx`, `plan.ts`, `grades.ts`, `SpreadChart.tsx`, `TargetsScreen.tsx` (grade labels and columns by kind); `wallList.ts` (anchor column, lead filter).
- Menu entries: none.
- Must not touch: `admin/`, `media/`, `live/`, `data/`, `TasksScreen.tsx`, `CalendarScreen.tsx`, anything under `push/`, any climber screen.

### Done looks like

- On a local copy with Katy's walls: a rope wall with anchors 1 to 8 is planned, two setters claim different anchors, take routes onto them, and the second setter can't take an anchor or a route the first holds.
- Two green routes on one anchor warn at once; red on anchor 3 beside green on anchor 4 warns both setters.
- Strip anchors 4 to 6 takes down exactly those routes.
- A published rope set appears in the climber app's Katy view with the right 5.x grades (one look at the climber app in its own context), and the rows it wrote match what the sync writes for a Katy route (a worker test compares the two).
- Every boulder test from round 2 passes unchanged; Silver Street screens look as they did (screenshot comparison of What's due, plan, board at 390 px before and after).

### Browser check at 390 px

A rope wall's plan grid with 5.x columns (scrolling inside the grid, not the page), the anchor board with eight anchors, taking a route onto an anchor, the route fields in the entry sheet and the climb editor, strip by anchor, the lead filter. Then desktop, then dark. Then Silver Street's boulder screens again, to show nothing moved.

---

## Track M: photos and video (wave 1)

**What it is for.** A setter can photograph a climb and a finished wall from the phone in their hand, and record a short video of a climb, the way Plastic's climb editor and set screen allow.

**Branch:** `claude/setter-r3-media`. **Migration:** `0045_setter_media.sql`.

**Where R2 stands.** R2 is not enabled on the Cloudflare account. The owner turns it on in the dashboard; the bucket, the binding and the deploy come after that, each on their yes. **This track finishes without the live bucket.** It follows the pattern the beta-video work already uses (`apps/worker/src/beta.ts`, `apps/worker/test/beta-route.test.ts`, the commented `r2_buckets` block in `apps/worker/wrangler.jsonc`): the binding is optional in `Env`; with no binding every media surface is hidden and the routes answer 503 `media_off`; tests run against the in-memory R2 the beta tests use; the browser check runs against `wrangler dev`'s local R2 (a local `--persist-to` folder, no account needed).

### Scope

1. **Storage.** One bucket (the `vektclimb-assets` bucket the beta-video go-live steps already name), keys under `setter/<gym>/<kind>/<id>.<ext>`. Whether setter media uses the existing `BETA` binding or a second binding to the same bucket is decided by reading `beta.ts` first; either way nothing in beta video changes. A `setter_media` table: `id`, `gym_id`, `climb_id` (setter climb, optional), `set_id` (optional), `kind` (`climb_photo`, `climb_video`, `set_photo`), `key`, `content_type`, `bytes`, `width`, `height`, `duration_s`, `created_by` (staff id), `created_at`, `deleted_at`.
2. **Upload.** Through the worker, staff of that gym only, with hard limits checked on the server before anything is stored: photos JPEG/PNG/WebP/HEIC up to 12 MB; video MP4/MOV/WebM up to 60 seconds and 100 MB (the beta-video limits; reuse its checks). Photos are downscaled in the browser before upload (longest side 2,000 px) so a phone on gym wifi isn't sending 12 MB; the original is not kept. A failed or abandoned upload leaves no row and no object.
3. **Viewing.** Media is served through the worker with short-lived signed URLs (reuse `signMedia` / `verifyMedia`'s approach), to staff of that gym. Whether climbers ever see setter photos is a climber-side decision and is not built here; the table and keys don't prevent it.
4. **Where it shows** (each through this track's own component in the Step 0 slots):
   - **Entry sheet:** a camera button beside Done. On a phone it opens the camera directly (`<input type="file" accept="image/*" capture="environment">`), takes the photo, shows a thumbnail, and uploads while the setter carries on; Done doesn't wait for it.
   - **Climb editor:** the climb's photos and video with add, replace and delete (holder or admin for a planned climb; any staff for a climb that is up, as round 1's edit rules).
   - **Wall screen:** "Photo of the set" in the set header: one or more photos of the finished wall, shown on the wall screen and in the past-sets list.
   - **Wall list rows:** a small thumbnail when a climb has a photo.
5. **Clean-up.** Deleting media marks the row and deletes the object. When a climb or set is deleted its media goes too. A sweep route an admin can run lists objects with no row and rows with no object (report only; no automatic deletes in this round).
6. **What the owner does to go live** (written into the PR and STATUS, not done by the session): enable R2 in the dashboard; create the bucket if beta video hasn't; uncomment or add the binding in `wrangler.jsonc`; remote migration 0045; deploy. Until then the app runs exactly as before with the media controls hidden.

### Files it owns

- New: `apps/worker/src/setter/media.ts`, `apps/worker/test/setter-media-*.test.ts`, `packages/shared/src/setterMedia.ts`, `apps/web/src/setter/apiMedia.ts`, `apps/web/src/setter/media/` (`CameraButton.tsx`, `ClimbMedia.tsx`, `SetPhotos.tsx`, `Thumb.tsx`, `downscale.ts`, tests).
- Edits in existing files: `apps/worker/src/index.ts` (the optional binding in `Env`, one line, if a second binding is used), `apps/worker/wrangler.jsonc` (a commented block beside the existing one; nothing uncommented), `apps/worker/src/setter/strip.ts` and `sets.ts` (one call each so deleted climbs and sets take their media with them). The slots in `EntrySheet.tsx`, `ClimbScreen.tsx` and `WallScreen.tsx` are filled by this track's components; those three files are not edited.
- Menu entries: none.
- Must not touch: `apps/worker/src/beta.ts` and the beta routes (read, don't change), `board/`, `admin/`, `ropes/`, `live/`, `data/`, `PlanScreen.tsx`, anything under `push/`.

### Done looks like

- On `wrangler dev` with local R2: from the entry sheet on a phone-width browser a photo is chosen, the thumbnail appears, Done lands without waiting, and the photo is on the climb when reopened. A 20-second video uploads and plays in the climb editor. A set photo shows on the wall screen.
- With the binding removed: no camera button, no media sections, routes answer 503 `media_off`, and nothing else in the app changes (a test, and one browser look).
- A 13 MB photo, a 61-second or 101 MB video, a wrong type, and a non-staff caller are each refused before any object is written (tests assert the bucket is empty afterwards).
- Deleting a climb with a photo leaves no row and no object.

### Browser check at 390 px

The camera button in the entry sheet (file chooser in desktop Chrome stands in for the camera; say so), the thumbnail and upload-in-progress states, the climb editor's media section with a video playing, set photos on the wall screen, the hidden state with no binding. Then desktop, then dark. On a real iPhone (owner): the camera opening straight from the button, and a HEIC photo. Say plainly what could only be checked on desktop.

---

## Track B: live and phone (wave 2, starts when R lands)

**What it is for.** The crew's real problem is people not telling each other things. Round 2 only tells you if the board is open. This track tells the setter who needs to know, keeps every screen current, and lets a setter keep working at the wall when the signal drops.

**Branch:** `claude/setter-r3-live`, cut from `claude/setter-r3-ropes` once that track is reviewed. **Migration:** `0046_setter_notify.sql`.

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
5. **Rope walls get the same treatment.** Notices name anchors where they would name stretches ("anchor 4"), and the three-tap finish and filters below work on the anchor board.
6. **Small ones from the audit that live in the board:** tapping your own chip opens the entry sheet directly (move, release and style become controls inside it), cutting a finish to three taps; filter the board by setter and by colour; claiming on a day you are marked off asks first ("You're marked off this day. Claim anyway?").

### Files it owns

- New: `apps/worker/src/setter/notify.ts` (writing notices, deciding who is told, sending pushes), `apps/worker/src/setter/notices.ts` (routes: list, mark read, subscribe, settings), `apps/worker/test/setter-notify-*.test.ts`, `packages/shared/src/setterLive.ts`, `apps/web/src/setter/apiLive.ts`, `apps/web/src/setter/live/` (`Bell.tsx`, `NoticesSheet.tsx`, `PushSettings.tsx`, `offlineQueue.ts`, `OfflineBar.tsx`, tests).
- Edits in existing files: `apps/worker/src/setter/claims.ts`, `tasks.ts`, `sets.ts`, `publish.ts`, `day.ts` (one call to `notify` beside each event, and `unread` on the payloads); `apps/worker/src/push/webpush.ts` and `apns.ts` (export what the setter sender needs; no behaviour change, and say so in the PR); `apps/web/src/setter/SetterShell.tsx` (the bell and the offline bar); `apps/web/src/setter/board/*` and `BoardScreen.tsx` (chip tap, filters, off-day prompt); `apps/web/src/setter/EntrySheet.tsx`, `ClimbScreen.tsx` (refresh and queue: this track does edit these two files' save paths; by wave 2 the other tracks' slot components are in place and untouched); `apps/web/src/setter/WallScreen.tsx` (wrapping the status save for the queue only). A photo upload is never queued offline in this round: the camera button says "No connection. Take it again when you're back online."
- No menu entries; the bell sits in the shell's top bar.
- Must not touch: `admin/`, `ropes/`, `media/`, `data/`, `PlanScreen.tsx` beyond reading, `ReportsScreen.tsx`, the count grid, Targets, Colours.

### Done looks like

- Two setters, two contexts: A takes a red beside B's green. B, sitting on the Tasks screen, sees the bell count rise within one refresh and reads "Sam's red V4 is next to your green V3: hard to tell apart"; tapping it opens the board at that wall.
- With push allowed in a desktop browser, the same event arrives as a system notification with the board closed.
- A head setter assigns a task and a stretch: the assignee gets one notice for each.
- Airplane mode (Playwright `context.setOffline(true)`): Done on a held slot shows "Saved on this phone, not sent yet (1)"; back online it sends and the board shows the tick. A queued save against a climb someone else changed surfaces as "Couldn't send" and nothing is overwritten. A claim offline is refused with the connection line.
- Worker tests: who is and isn't told for each event (never the actor; only staff of that gym; a removed setter gets nothing), a notice and its event land in one batch, a push failure never fails the request.

### Browser check at 390 px

The bell and notices sheet, the push settings sheet with the iPhone steps, the offline bar in each state, the "someone else changed this climb" choice on the climb editor, the three-tap finish from a chip, the board filters. Then desktop, then dark. On a real iPhone (owner): push after adding to the home screen. Say plainly what could only be checked on desktop.

---

## Track C: climber-facing and data (wave 2, starts when A or M lands)

**What it is for.** What Plastic gives a gym beyond the setting day: cards on the wall, feedback read by the setters who set the climb, files a manager can take away, and control over what climbers see.

**Branch:** `claude/setter-r3-data`, cut from whichever of A or M landed first (rebase onto the others as they land). **Migration:** `0047_setter_climber_view.sql`.

### Scope

1. **Printable climb cards with a VEKT QR.** From a wall's current or planned set: choose climbs, a layout (wide, narrow, small) and toggles (colour name, grade, gem, setters, date set, style). The QR opens that climb on VEKT (`/c/<live climb id>` if the climber app has such a route; read `apps/web/src/router.tsx` and use the existing deep link to a wall's climb; if there is none, link to the gym map with the wall selected and note it). Print through the browser (`@media print`, A4 and Letter, cut marks); no PDF library. A QR generator dependency is allowed (one small, no-network library; name it in the PR). A card shows the climb's photo when track M has landed and the climb has one (a toggle), a route's anchor and lead-only mark when track R has landed, and prints 5.x grades for rope walls.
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
- Must not touch: `board/`, `admin/`, `ropes/`, `media/`, `live/`, `WallScreen.tsx` (the Cards screen links from the menu and takes a wall as a parameter, so no button is added to the wall screen in this round), anything under `push/`. Exports and reports label grades by wall kind through track R's helper once it is in.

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

- **`WallScreen.tsx`, `EntrySheet.tsx`, `ClimbScreen.tsx`**: Step 0 gives A, R and M their own slot components, so in wave 1 none of them edits these three files. In wave 2, B edits the save paths of the entry sheet and the climb editor and wraps the wall screen's status save; nothing else is running in those files by then.
- **The board, the checks and the day read** belong to R in wave 1 (A adds one age chip to a wall heading and nothing else). B takes them over in wave 2 from R's branch.
- **`SetterShell.tsx`**: A and C add menu entries, B adds the bell and the offline bar. Different parts of the file.
- **Wall settings**: A builds the Walls admin screen; R needs a wall's kind and anchors set. Whichever lands second moves R's small settings sheet into A's screen (a short follow-up).
- **Gym settings**: A builds the settings screen; R's rope default rotation and C's "What climbers see" each add a section to it once both exist; until then each has its own small screen.
- **Wall names**: once A lands, the others show wall names through A's helper. Until then they use `wallLabel` from `api.ts` as today; A keeps that export working.
- **Grade labels**: once R's first commit lands (`gradeLabelOf` by kind), every track rebases onto it; it is deliberately R's first task and is tiny.
- **Notices for new events**: an event from A, R, M or C worth telling people about (a wall retired, a photo added to your climb) is a follow-up after B lands, not part of those tracks.

## Blocked on the owner (not in any track)

- **The turnover quota.** The app shows how many walls are over their rotation. A quota number needs Momentum's definition: walls or climbs, per week or per month, per gym or per wall type, and whether slow walls (top-out, speed, training) count.
- **Plastic's age colours, if they can't be read.** Track A's first task is to find the exact colours and thresholds; they are not in the audit or map docs. If the public web-app code doesn't give them, a screenshot of Plastic's wall list from the owner does.
- **Turning R2 on.** Track M builds and tests against local R2 and finishes without the live bucket. Enabling R2 in the dashboard, the binding, the remote migration and the deploy are the owner's, in that order.
- **How a rope reset is run at Katy.** Track R starts from stated assumptions (plan per anchor, a setter takes whole anchors). Ten minutes of the owner describing a rope setting day, as they did for boulders, will change details before much is built.
- **A comment card and rating from climbers.** Track C shows what climbers already give. Letting a climber leave a comment or stars on a climb is a climber-app feature, owned by the climber side.
- **A wall drawing tool and editing the gym map.** Track A adds a wall by tapping its line. Tracing shapes, pads and 3D parts in the app stays a developer job for now.
- **Whether climbers see set age or setter photos.** Both are stored so they could be shown; neither is shown to climbers in this round.
- **Going live.** Switching a gym off Plastic (`run_by_vekt`) stops Plastic updates for that gym and needs the remote migrations 0035 to 0047. Only on the owner's yes.

## Not in round 3 (later, by choice)

Setter tag groups beyond VEKT's 18 skills and custom tags; a viewer role; projected gym spread after a reset on the plan; recurring tasks and comments on calendar days; "last chance to climb" messages; automated monthly report emails; public map embed; gym info menu and news; challenges; a socket-based board (only if 4-second refresh proves too slow in real use); Google and Apple sign-in on the setter page.
