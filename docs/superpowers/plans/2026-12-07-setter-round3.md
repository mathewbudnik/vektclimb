# Setter round 3: build what the audit found missing, plus ropes, age colours and media

2026-12-07, revised the same day after the owner's answer on the blocked list ("Round 3 for ropes, match the colours Plastic has for time elapsed since set, turn on R2 for now"). A plan only: nothing here is built yet. Sources: the gap lists in `docs/superpowers/specs/2026-12-07-setter-audit.md` (including its "Closed since" section, so nothing already built is repeated), "Still open" in `docs/overnight/2026-12-06-setter-round2-decisions.md`, and the Plastic audit and map docs on `claude/setter-backend-ae44b1`.

## Six tracks, one session each

The owner's rule (2026-12-07): every track is its own session ("All on separate agents"), at most three running at once. Each track section below is written to be handed to a fresh session on its own: it opens with a **Start here** card (base branch, worktree, migration, what to read), then scope, the files it owns, what done looks like and its browser check. A session needs that section plus "What every track must follow" and nothing else from this file.

| Track | Section heading | Branch | Migration | Can start |
|---|---|---|---|---|
| **A** | Track A: gym admin | `claude/setter-r3-admin` | 0043 (spare 0049) | after Step 0 |
| **R** | Track R: ropes | `claude/setter-r3-ropes` | 0044 (spare 0050) | after Step 0 |
| **M** | Track M: photos and video | `claude/setter-r3-media` | 0045 (spare 0051) | after Step 0 |
| **T** | Track T: age colours | `claude/setter-r3-age` | 0048 only if needed (spare 0054) | after Step 0; small (a few hours), can run in any free seat |
| **B** | Track B: live and phone | `claude/setter-r3-live` | 0046 (spare 0052) | when R has landed (both rework the board and the entry sheet) |
| **C** | Track C: climber-facing and data | `claude/setter-r3-data` | 0047 (spare 0053) | when A or M has landed, whichever is first |

Suggested order with three seats: A, R and M first; T in the first seat that frees up (or first of all, since it is short and the owner asked for it by name); then B after R, and C after A or M. "Landed" means built, reviewed and committed on its local branch; nothing is pushed or merged without the owner's yes.

## What every track must follow

- **Base.** Round 2 is local only. Each track makes its own worktree and branches from the local branch named on its Start here card. Local branches are visible to every worktree of this repo, so no push is needed. Tracks A, R, M and T branch from `claude/setter-r2-done`, which is round 2 plus the Step 0 seams commit (the same commit as the tip of `claude/setter-r2-1-due`). B branches from R's branch and C from A's or M's, so each starts with the work it waited for in place. Make the worktree with `git worktree add ../<name> -b <branch> <base>` from any checkout of this repo, then `npm install` in it.
- **Step 0, once, before any track starts: seams.** Several screens are needed by more than one track. One small commit, made by the round 2 session on `claude/setter-r2-1-due` (with `claude/setter-r2-done` moved to it), changes no behaviour and adds named places for each track to fill. Each slot renders a component from a track's own folder that starts as a stub rendering nothing:
  - `WallScreen.tsx`: `admin/WallHeaderActions`, `admin/WallSelectionActions`, `ropes/WallRopeControls`, `media/SetPhotos`, `media/RowThumb`, `age/AgeChip` in the set header.
  - `EntrySheet.tsx` and `ClimbScreen.tsx`: `ropes/RouteFields`, `media/CameraButton` (entry sheet) and `media/ClimbMedia` (climb editor).
  - `GymScreen.tsx` (What's due rows), `board/WallBoard.tsx` (wall heading), `CalendarScreen.tsx` (due marks): `age/AgeChip`.
  After that a track fills its own stubs and does not edit those screens, except where its section says so. A track that finds it needs a slot Step 0 didn't make asks the round 2 session to add it there and rebases; it does not edit the shared screen itself. Step 0 is done: see "Step 0 commits" at the end of this section.
- **Merge order when the owner says go:** round 1 (PR #31) → round 2 with Step 0 → `setter-history-import` → A, R, M, T in any order → B and C. Each PR targets the branch below it until those merge.
- **Migrations.** Round 2 ends at 0041. `setter-history-import` takes 0042. Then one file per track, numbers in the table above and on each Start here card; a track that needs a second file takes its spare and nothing else. Local only: no remote migration without the owner's yes.
- **Shared files: add, don't rearrange.**
  - `apps/worker/src/setter/routes.ts`: each track adds exactly one import line and one `route('/', …)` line, at the end.
  - `apps/web/src/setter/routes.tsx`: each track adds its routes at the end of the list.
  - `apps/web/src/setter/SetterShell.tsx`: only the menu array changes (track B also adds the bell); the entries each track adds are named in its section.
  - `packages/shared/src/setter.ts` and `apps/web/src/setter/api.ts`: **not edited**, with one exception given to track R below. Each track puts its schemas in its own shared file and its queries in its own api file (named in its section) and exports the shared file from `packages/shared/src/index.ts` with one line at the end.
- **Never** edit climber screens (`apps/web/src/` outside `setter/`) or game code (`apps/worker/src/` outside `setter/` and the files a track is given by name). Tracks R and C have named exceptions.
- **Nothing paid (owner, 2026-12-07: "I don't want to pay for anything yet").** No track may need a paid service, a new paid Cloudflare product, or anything that asks for billing. R2 stays off on the account. Push uses only the web push and APNs code already in the repo. If a task turns out to need something paid, stop that task, mark it blocked in the track's report, and build the rest.
- **Hard rules from CLAUDE.md:** Plastic is read-only; no deploy, push, merge or remote migration without the owner's yes; commit locally; no secrets in the repo; UI copy plain and specific; VEKT look (plain pages, one indigo primary per screen, pill buttons, sentence-case headings).
- **Done means checked.** Every screen clicked through in a real browser at 390 px and at desktop width, light and dark, console clean, screenshots in `docs/screenshots/setter-r3/<track>/`. The local stack recipe is in `docs/overnight/2026-12-06-setter-round2-decisions.md` ("Trying it yourself"). Two setters need two browser contexts; opening the climber map in a setter context ends its session.
- **Tests.** Worker route tests on the in-memory D1 with `apps/worker/test/setter-fixture.ts`; pure helpers unit-tested; the three typechecks clean; existing suites stay green (142 shared, 1,338 worker, 967 web at the start of round 3).

**The owner on turnover and tags (2026-12-07, after the tracks started; "not a hard definition yet, still in the workings").** In their words: *"for all of the boulders across the board, I think it's a 8 week turnaround. So none of the boulders on any of the walls can exceed 8 weeks. And for ropes, ideally it's less than 12, but I think 16 weeks is like the upper limit... there's specific walls that have a much slower turnover. For those specific walls, we don't necessarily need to worry about them nearly as much."* On tags: *"Right now, there's a QR, there's the grade, there's the color. It's kind of hard to see the color. They have setter as well, but I think more recently we've been opting to not put setter name on the boulders, just the grade and color and the QR to scan. But maybe if there's like an additional tag that says like comp wall or what zone on the tag itself, that way it's like easier to distinguish."* They also said there are plans to cut the density in the gyms (fewer climbs per wall), so no count should be hard-coded. What each track takes from this is written in its own section: R (rope rotation: target 12 weeks, limit 16), T (age steps for ropes), A (slow walls), C (card defaults).

**Step 0 commits (done 2026-12-07):** `efcb533` adds the nine stubs and their slots (28 inserted lines across the six host screens, no other change); `c377dc5` makes the day read, the wall read and the calendar's due walls carry each wall's `ageDays` and `rotationWeeks`, and passes them to every `AgeChip` slot. Each stub is a named export returning null with typed props, and `apps/web/src/setter/seams.test.tsx` asserts each renders nothing: a track replaces its own stub's body and updates that test for its component. Tests after Step 0: 142 shared, 1,338 worker, 967 web; typecheck clean. Slots and their props:
  - `admin/WallHeaderActions` `{ slug, role, wall, set, refresh }` and `admin/WallSelectionActions` `{ slug, role, wall, set, selectedIds, clearSelection, refresh }` (wall screen header and selection bar).
  - `ropes/WallRopeControls` `{ slug, role, wall, set, refresh }` (wall screen, under the set notes) and `ropes/RouteFields` `{ slug, wallId, climb, readOnly, onSaved }` (entry sheet above More; climb editor after the grade and colour fields).
  - `media/CameraButton` `{ slug, climb, readOnly }` (entry sheet footer, between Cancel and Done), `media/ClimbMedia` `{ slug, climb, readOnly }` (climb editor, end of the form), `media/SetPhotos` `{ slug, wall, set, role }` (wall screen, under the set notes), `media/RowThumb` `{ slug, climb }` (first child of each wall-list row).
  - `age/AgeChip` `{ ageDays, rotationWeeks, where }` on each What's due row, the wall screen's current-set header, each wall heading on the board and each due wall in the calendar's day panel, all receiving real values.

---

## Track A: gym admin

**What it is for.** A head setter can run the gym's structure without a developer: add and retire walls, name and order them, change the gym's details, fix a set that went up by mistake, and manage people.

### Start here

| | |
|---|---|
| Base branch | `claude/setter-r2-done` (local) |
| Your branch and worktree | `claude/setter-r3-admin`; `git worktree add ../setter-r3-admin -b claude/setter-r3-admin claude/setter-r2-done` |
| Migration | `apps/worker/migrations/0043_setter_admin.sql` (spare: 0049) |
| Read before anything | "What every track must follow" above; `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Words, Who can do what, "Changed during the build"); `docs/superpowers/specs/2026-12-07-setter-audit.md` Part 1 §2 and its Must list; `apps/worker/src/setter/gym.ts`, `wall.ts`, `sets.ts`, `publish.ts`, `strip.ts`; `tools/import-*.ts` and `apps/worker/src/plastic/place.ts` for how wall geometry is built |
| First deliverable | your own task plan, `docs/superpowers/plans/2026-12-0X-setter-r3-admin.md` |
| Runs alongside | R, M, T. Waits for nothing but Step 0 |

### Scope

1. **Walls.**
   - *Rename:* a shown name per wall, stored as a new `setter_walls.label` (null = today's behaviour). `walls.name` is **not** changed: `packages/shared/src/wallNames.ts` and the Plastic sync key on it. Everything in the setter app that shows a wall name goes through one helper that prefers the label. The climber map keeps its own names in this round.
   - *Slow walls (owner, 2026-12-07):* some walls turn over much more slowly on purpose and "we don't necessarily need to worry about them nearly as much". The Walls screen has a plain "Slow wall: leave out of what's due" switch per wall, which stores rotation 0 (already supported: no due date, no age colour, never counted as over) and lists those walls in their own group at the bottom of What's due with their age shown in grey.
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
- Edits in existing files: `apps/web/src/setter/UsersScreen.tsx` (role control); the wall screen's controls (Add one climb, Delete this plan, Delete this set, bulk edit entry) go in `admin/WallHeaderActions.tsx` and `admin/WallSelectionActions.tsx`, the stubs Step 0 made, so `WallScreen.tsx` itself is not edited; `apps/web/src/setter/TagSheet.tsx`'s sibling for bulk edit goes in `admin/BulkEditSheet.tsx`, `apps/worker/src/setter/climbs.ts` (the bulk edit route, appended), `apps/web/src/setter/api.ts` is not edited (the wall-name helper moves to `apiAdmin.ts` and `api.ts`'s `wallLabel` re-exports it: the one allowed line).
- Menu entries: under the admin group, "Walls" and "Gym settings".
- Must not touch: `board/`, `GymScreen.tsx`, `CalendarScreen.tsx`, `PlanScreen.tsx`, `ReportsScreen.tsx`, `TasksScreen.tsx`, `WallScreen.tsx`, `EntrySheet.tsx`, `ClimbScreen.tsx`, anything under `ropes/`, `media/`, `age/`, `live/`, `data/`, `apps/web/src/push/` or `apps/worker/src/push/`.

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

## Track R: ropes

**What it is for.** Momentum Katy has rope walls. Round 2 is built around boulders: a stretch of four, V grades, a spot on the floor plan. This track makes the setter tool work on a rope wall, anchor by anchor, without changing how boulder walls behave.

### Start here

| | |
|---|---|
| Base branch | `claude/setter-r2-done` (local) |
| Your branch and worktree | `claude/setter-r3-ropes`; `git worktree add ../setter-r3-ropes -b claude/setter-r3-ropes claude/setter-r2-done` |
| Migration | `apps/worker/migrations/0044_setter_ropes.sql` (spare: 0050) |
| Read before anything | "What every track must follow" above; `docs/superpowers/specs/2026-12-06-setter-round2-design.md` whole (this track changes its core: Words, The checks, the board, "Changed during the build"); the Plastic audit and map docs on branch `claude/setter-backend-ae44b1` (`git show origin/claude/setter-backend-ae44b1:docs/superpowers/specs/2026-12-06-plastic-audit.md`, same for `-plastic-map.md`) for every mention of anchors, routes and lead; `packages/shared/src/setterChecks.ts`, `gyms.ts`; `apps/worker/src/plastic/toSnapshot.ts`, `place.ts`; `apps/worker/src/setter/claims.ts`, `day.ts`, `publish.ts` |
| First deliverable | your own task plan, `docs/superpowers/plans/2026-12-0X-setter-r3-ropes.md`, built on the owner's account in item 4 |
| First commit | `gradeLabelOf` by kind (item 2), on its own, so the other tracks can rebase onto it early |
| Runs alongside | A, M, T. **B must not start until this track has landed** |

**Read first.** The owner's account of a rope setting day is quoted in item 4 below and settles the main design question. What the Plastic audit lists for ropes (and nothing more is known): climb types bouldering (1) and routes (2), each with its own staleness threshold; a wall has an **anchor range** (start..end) and a climb type; a climb has an **anchor** number and a **lead-only** flag; the wall list has an anchor column and a "Lead / TR only" filter; strip **by anchors** (`stripByAnchors`: "every climb on anchors 4 to 6"); grading systems (US, French, UIAA) for routes. Also read how the Plastic sync already stores Katy's routes in the game tables (`apps/worker/src/plastic/toSnapshot.ts`, `place.ts`: the grade label and `grade_numeric` for a 5.x grade, where a route's pin goes) and how the climber app treats `Discipline = 'boulder' | 'rope'` (`packages/shared/src/gyms.ts`), so what the setter tool publishes for a route matches what the sync writes today. The few things still to ask the owner are listed at the end of item 5.

### Scope

1. **A rope wall.** `setter_walls.kind` (`boulder` | `rope`, default from `walls.kind`), `anchor_start` and `anchor_end`. Set on a small settings sheet in this track's own `ropes/WallRopeControls` slot on the wall screen (admin only); it moves into track A's Walls screen in a follow-up once both exist.
2. **Rope grades.** A grade scale per kind: boulders keep V0 to V17; routes use the US scale the sync already produces for Katy (5.5 … 5.14 with letters; take the exact list and its numeric order from the sync's own parsing, not from memory). Stored as the same integer column with the wall's kind deciding the label. **The one allowed edit to `packages/shared/src/setter.ts`:** `gradeLabelOf` gains a kind argument and every existing caller passes `'boulder'` (a mechanical change, done first, reviewed on its own, so other tracks can rebase early). Colours' grade ranges, the count grid's columns, targets and reports all label by kind.
3. **Anchors on climbs.** `setter_climbs.anchor` (integer, null for boulders) and `lead_only` (0/1). The climb editor and entry sheet show both for a rope wall (through the route-fields slot from Step 0). Spot on the wall: a route's place is its anchor; its pin is derived from the anchor's position along the wall's line (anchors spread evenly from `anchor_start` to `anchor_end` unless the sync's data gives real positions), so tapping the 3D view is not needed for routes.
4. **Planning a rope wall, as the owner described it (2026-12-07).** In their words: *"Setting days at Katy, we set 2 apiece. Generally speaking, people are either on the same anchor or they're setting 1 on 2 separate anchors. So like generally speaking, it's 1 anchor and then 2 on the next anchor, then 1 on the next anchor and then 2 on the next anchor. And same rules apply with colors. Like each anchor shouldn't have 2 warms or 2 colds, and generally speaking, you try to do warm, cold, warm, cold. Obviously, because it's like 1 anchor, then 2 anchors, it's not perfect for ropes, but generally speaking, same kind of rules apply, like no red, green on top of each other. Try to avoid red, pink, orange on top of each other, especially for ropes, because they can often kind of blend into one another."*
   What that means for the build:
   - **A hand is 2 routes**, not 4. A rope wall's `stretch_size` is 2 by default.
   - **A setter's two routes are either on one anchor or one on each of two anchors next to each other.** So the unit a setter claims is a pair of route places, and a pair can straddle two adjacent anchors. A rope wall is laid out as anchors left to right, each anchor holding 1 or 2 route places (the usual pattern is 1, 2, 1, 2…; the number of places per anchor is set per wall, per anchor, by the plan or the head setter, default alternating 1 and 2 from `anchor_start`).
   - **In the data** this still reuses round 2's stretch rows and claim rules, so the server's one-holder guarantees carry over unchanged: route places are numbered left to right across the wall (anchor by anchor), a stretch is two consecutive places, and each place also records its anchor. `stretch` and `pos` keep their meaning; `setter_climbs.anchor` says which anchor a place is on. Nothing in `claims.ts`'s logic changes; what changes is how places map to anchors and how the board draws them.
   - **On the board** a rope wall shows anchors left to right, each with its 1 or 2 places; a setter's claimed pair is outlined across the anchor or the two anchors it covers. On the plan screen a rope wall's grid is the same colour × grade counts.
5. **Checks for ropes** (`setterChecks` gains a kind per wall; boulder behaviour and its tests don't change). From the owner's words above:
   - **Two routes on one anchor** ("on top of each other") are the closest neighbours there are. They must not be the same colour, must not both be warm or both be cool, must not be a hard-to-tell-apart pair (red and green), and must not be two of red, pink and orange. On a rope these are listed first and worded more strongly than on boulders, because the owner says those colours "blend into one another" on a rope ("Red and orange on anchor 4 will blend together").
   - **Red, pink and orange** are treated as one blend group on rope walls: any two of them on the same anchor or on neighbouring anchors warn, in addition to the ordinary warm-next-to-warm rule. Store the group as data (a named colour group per gym, seeded with the colours named red, pink and orange), not as hard-coded names.
   - **Neighbouring anchors** follow the boulder rules: warm and cool should alternate along the wall; same colour, hard-to-tell-apart pairs and same family warn; black and other neutrals are exempt from the colour rules. The owner says alternation "is not perfect for ropes" because anchors hold 1 then 2 routes, so on rope walls the same-family warning between *neighbouring anchors* is a mild note, and the same-family warning *on one anchor* is the firm one.
   - **A hand** is the setter's two routes: two of the same grade warn; two of the same colour warn.
   - **A duplicate** is the same colour and grade on the same wall.
   - Still to ask the owner when the track starts (none of it blocks planning): how lead-only routes are chosen and whether they count against the spread target; how many routes a rope setting day usually covers; whether a setter ever takes more than one pair.
6. **Strip by anchor** on the wall screen: pick anchors, strip every route on them (same guard rules as strip by colour), and the "Lead / TR only" filter and an anchor column on the wall list.
7. **Rotation for ropes (owner, 2026-12-07).** Ropes should turn over in under 12 weeks, and 16 weeks is the upper limit. Boulders must not exceed 8 weeks. So a gym keeps two numbers per kind: a **target** and a **limit**. For boulders both are 8. For ropes the target is 12 and the limit 16 (`setter_gyms.stale_weeks_rope` default 12 and `limit_weeks_rope` default 16; boulders keep `stale_weeks` 8 as both). Each wall can still have its own rotation, and a slow wall is marked "no rotation" (0), which round 2 already supports. What's due says "due" at the target and "over the limit" at the limit for a rope wall. The numbers are the owner's current understanding, not Momentum's written rule, so both stay editable by a head setter. **A second allowed edit to `packages/shared/src/setter.ts` for this track:** the due, day and wall shapes and the calendar's due walls gain `limitWeeks: z.number().optional()` beside `rotationWeeks` (absent means the limit equals the target, which is every boulder wall). It is optional so no other track's code or test fixtures have to change; track T reads it with `limitWeeks ?? rotationWeeks`. `stale_weeks_rope` may stay nullable (null = use the default of 12) as long as the resolved target for a rope wall is 12 when nothing is set, and `limit_weeks_rope` defaults to 16.
8. **Publishing a rope set** writes the game tables the way the sync does for Katy today (grade label, numeric, pin, colours), so the climber app shows it without climber-side changes. **Named exception to "never edit game code": none expected.** If the sync's rope handling can't be matched from the setter side without a change outside `setter/`, stop and report it rather than edit.

### Files it owns

- New: `apps/worker/src/setter/ropes.ts` (wall kind and anchors, strip by anchor, kind-aware helpers), `apps/worker/test/setter-ropes-*.test.ts`, `packages/shared/src/setterRopes.ts` (grade scales, anchor helpers), `apps/web/src/setter/apiRopes.ts`, `apps/web/src/setter/ropes/` (`RouteFields.tsx` and `WallRopeControls.tsx` for the Step 0 slots, `AnchorBoard.tsx`, `AnchorPicker.tsx`, `StripByAnchor.tsx`, tests).
- Edits in existing files (this track is the one allowed to change the core flow, which is why track B waits for it): `packages/shared/src/setterChecks.ts` and its tests (kind per wall, the per-anchor rules); `packages/shared/src/setter.ts` (`gradeLabelOf` only); `apps/worker/src/setter/day.ts`, `claims.ts`, `publish.ts`, `strip.ts`, `due.ts`, `reports.ts` (kind-aware labels and the anchor fields; no change to claim logic); `apps/web/src/setter/board/*` (a rope wall renders `AnchorBoard`), `CountGrid.tsx`, `plan.ts`, `grades.ts`, `SpreadChart.tsx`, `TargetsScreen.tsx` (grade labels and columns by kind); `wallList.ts` (anchor column, lead filter).
- Menu entries: none.
- Must not touch: `admin/`, `media/`, `age/`, `live/`, `data/`, `WallScreen.tsx`, `EntrySheet.tsx`, `ClimbScreen.tsx`, `GymScreen.tsx`, `TasksScreen.tsx`, `CalendarScreen.tsx`, anything under `push/`, any climber screen.

### Done looks like

- On a local copy with Katy's walls: a rope wall with anchors 1 to 8 holding 1, 2, 1, 2… routes is planned; one setter claims a pair on a single anchor, another claims a pair that straddles two neighbouring anchors, each takes two routes, and neither can take a place or a route the other holds.
- Red and orange on one anchor warn at once with the blend wording; two warm routes on one anchor warn; red on anchor 3 beside green on anchor 4 warns both setters; black beside anything doesn't.
- Strip anchors 4 to 6 takes down exactly those routes.
- A published rope set appears in the climber app's Katy view with the right 5.x grades (one look at the climber app in its own context), and the rows it wrote match what the sync writes for a Katy route (a worker test compares the two).
- Every boulder test from round 2 passes unchanged; Silver Street screens look as they did (screenshot comparison of What's due, plan, board at 390 px before and after).

### Browser check at 390 px

A rope wall's plan grid with 5.x columns (scrolling inside the grid, not the page), the anchor board with eight anchors in the 1, 2, 1, 2 pattern, a pair on one anchor and a pair across two, the blend warning, the route fields in the entry sheet and the climb editor, strip by anchor, the lead filter. Then desktop, then dark. Then Silver Street's boulder screens again, to show nothing moved.

---

## Track M: photos and video

**What it is for.** A setter can photograph a climb and a finished wall from the phone in their hand, and record a short video of a climb, the way Plastic's climb editor and set screen allow.

### Start here

| | |
|---|---|
| Base branch | `claude/setter-r2-done` (local) |
| Your branch and worktree | `claude/setter-r3-media`; `git worktree add ../setter-r3-media -b claude/setter-r3-media claude/setter-r2-done` |
| Migration | `apps/worker/migrations/0045_setter_media.sql` (spare: 0051) |
| Read before anything | "What every track must follow" above; `docs/superpowers/specs/2026-12-06-beta-video-design.md` and `docs/superpowers/plans/2026-12-06-beta-video.md` (how R2 is used, signed URLs, limits, the go-live steps); `apps/worker/src/beta.ts`, `apps/worker/test/beta-route.test.ts` (the in-memory R2), the commented `r2_buckets` block in `apps/worker/wrangler.jsonc`; `apps/web/src/setter/EntrySheet.tsx`, `ClimbScreen.tsx`, `WallScreen.tsx` to see the slots |
| First deliverable | your own task plan, `docs/superpowers/plans/2026-12-0X-setter-r3-media.md` |
| Runs alongside | A, R, T. Waits for nothing but Step 0. **Does not need R2 enabled on the account** |

**Where R2 stands.** R2 is not enabled on the Cloudflare account and stays off: the owner doesn't want to pay for anything yet. So photos and video are built and tested against local R2 only (`wrangler dev`, which needs no account and costs nothing) and then stay hidden behind the missing binding, exactly as beta video does today, until the owner decides to turn R2 on. **This track finishes without the live bucket and must not enable, create or bind anything on the account.** It follows the pattern the beta-video work already uses (`apps/worker/src/beta.ts`, `apps/worker/test/beta-route.test.ts`, the commented `r2_buckets` block in `apps/worker/wrangler.jsonc`): the binding is optional in `Env`; with no binding every media surface is hidden and the routes answer 503 `media_off`; tests run against the in-memory R2 the beta tests use; the browser check runs against `wrangler dev`'s local R2 (a local `--persist-to` folder, no account needed).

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
6. **What the owner would do to go live, when they choose to pay for R2** (written into the PR and STATUS, not done by the session and not scheduled): enable R2 in the dashboard; create the bucket if beta video hasn't; uncomment or add the binding in `wrangler.jsonc`; remote migration 0045; deploy. Until then the app runs exactly as before with the media controls hidden.

### Files it owns

- New: `apps/worker/src/setter/media.ts`, `apps/worker/test/setter-media-*.test.ts`, `packages/shared/src/setterMedia.ts`, `apps/web/src/setter/apiMedia.ts`, `apps/web/src/setter/media/` (`CameraButton.tsx`, `ClimbMedia.tsx`, `SetPhotos.tsx`, `Thumb.tsx`, `downscale.ts`, tests).
- Edits in existing files: `apps/worker/src/index.ts` (the optional binding in `Env`, one line, if a second binding is used), `apps/worker/wrangler.jsonc` (a commented block beside the existing one; nothing uncommented), `apps/worker/src/setter/strip.ts` and `sets.ts` (one call each so deleted climbs and sets take their media with them). The slots in `EntrySheet.tsx`, `ClimbScreen.tsx` and `WallScreen.tsx` are filled by this track's components; those three files are not edited.
- Menu entries: none.
- Must not touch: `apps/worker/src/beta.ts` and the beta routes (read, don't change), `WallScreen.tsx`, `EntrySheet.tsx`, `ClimbScreen.tsx`, `board/`, `admin/`, `ropes/`, `age/`, `live/`, `data/`, `PlanScreen.tsx`, anything under `push/`.

### Done looks like

- On `wrangler dev` with local R2: from the entry sheet on a phone-width browser a photo is chosen, the thumbnail appears, Done lands without waiting, and the photo is on the climb when reopened. A 20-second video uploads and plays in the climb editor. A set photo shows on the wall screen.
- With the binding removed: no camera button, no media sections, routes answer 503 `media_off`, and nothing else in the app changes (a test, and one browser look).
- A 13 MB photo, a 61-second or 101 MB video, a wrong type, and a non-staff caller are each refused before any object is written (tests assert the bucket is empty afterwards).
- Deleting a climb with a photo leaves no row and no object.

### Browser check at 390 px

The camera button in the entry sheet (file chooser in desktop Chrome stands in for the camera; say so), the thumbnail and upload-in-progress states, the climb editor's media section with a video playing, set photos on the wall screen, the hidden state with no binding. Then desktop, then dark. On a real iPhone (owner): the camera opening straight from the button, and a HEIC photo. Say plainly what could only be checked on desktop.

---

## Track T: age colours

**What it is for.** The owner wants VEKT to show how long a set has been up in the same colours Plastic uses, so a crew that knows Plastic reads VEKT's lists at a glance.

### Start here

| | |
|---|---|
| Base branch | `claude/setter-r2-done` (local) |
| Your branch and worktree | `claude/setter-r3-age`; `git worktree add ../setter-r3-age -b claude/setter-r3-age claude/setter-r2-done` |
| Migration | none expected. If Plastic's scheme turns out to need a stored setting (a threshold per climb type), `apps/worker/migrations/0048_setter_age.sql` (spare: 0054) |
| Read before anything | "What every track must follow" above; the Plastic audit and map docs on branch `claude/setter-backend-ae44b1` (`git show origin/claude/setter-backend-ae44b1:docs/superpowers/specs/2026-12-06-plastic-audit.md`: "How this was gathered", §5 "Staleness", the Gym row of the data model); `apps/web/src/setter/due.ts` (`dueLabel`, today's three tones), `apps/worker/src/setter/due.ts` |
| First deliverable | the short note recording the owner's account as the source (see below), then the chip |
| Runs alongside | A, R, M. Small: a few hours once the values are known |

### Scope

- **The owner's account (2026-12-07), which is what gets built:** *"no color for the first like 4 weeks, and then I think it turns into like an orange after that, kind of like an orange from like 4 to 8 weeks, and then 8 weeks plus it turns red."* So: **no colour under 4 weeks, orange from 4 weeks up to 8 weeks, red at 8 weeks and over.**
- **What is still not recorded: the exact colours.** The Plastic audit and map docs only say each climb type has a "staleness threshold in weeks" and that walls past it "show a warning"; no colour values are written anywhere in the repo, and the owner's "I think" and "like" are theirs. The track records the owner's account as the source in a short note, `docs/superpowers/specs/2026-12-0X-plastic-age-colours.md`, and uses VEKT's own orange and red tokens for the two steps. It may then confirm the exact hex values and whether 4 and 8 are fixed or follow the gym's staleness threshold by reading Plastic's public web-app code (`set.plastick.rocks`; reading it sends nothing to Plastic and writes nothing) and adjust the tokens if they differ. **It does not block on that.**
- **4 and 8 weeks against a wall's own rotation.** Boulders turn over in 8 weeks (owner), so the owner's numbers are "half the rotation" and "the rotation". The plan's call, for the owner to correct: orange starts at half a wall's rotation and red at its rotation, which gives exactly 4 and 8 weeks on an 8-week wall. A wall marked no rotation (the slow walls the owner says "we don't necessarily need to worry about") shows no colour.
- **Ropes (owner, 2026-12-07): under 12 weeks is the aim, 16 weeks the upper limit.** For a rope wall: no colour under half the target (6 weeks), orange from there up to the limit, red at the limit (16 weeks) and over; the chip's words say which side of the 12-week target it is on ("13 weeks up, past the 12-week aim"). `ageTone` therefore takes a target and a limit, which are equal for boulders. Track R stores the two rope numbers; until it has landed, `ageTone` is called with limit = target and rope walls behave like boulders with their own rotation.
- **Then build one helper**, `ageTone(ageDays, targetWeeks, limitWeeks = targetWeeks)` in `packages/shared/src/setterAge.ts`, returning `none`, `orange` or `red` by the rule above, with the colours as named tokens that work in light and dark.
- **Where it shows:** the What's due list (an age chip on each row, replacing today's three-tone label colour), the wall screen's set header, each wall heading on the board, the calendar's due marks. (Track A's Walls admin list renders the same `AgeChip` once both have landed.) The setter tool has no gym-wide map yet (it is on the "later" list); when it gets one, walls are tinted with the same helper. The climber map is not changed in this round: whether climbers see set age is the owner's call.
- Colour is never the only signal: every chip carries the age in words ("5 weeks up").

### Files it owns

- New: `docs/superpowers/specs/2026-12-0X-plastic-age-colours.md` (the values and their source), `packages/shared/src/setterAge.ts` (`ageTone` and its tokens) with tests, `apps/web/src/setter/age/` (`AgeChip.tsx`, the stub Step 0 made, and its test). If a setting is needed: `apps/worker/src/setter/age.ts` and one test file.
- Edits in existing files: `apps/web/src/setter/due.ts` (`dueLabel` keeps its wording; its tone comes from `ageTone`), the app's colour tokens file if new tokens are needed (add, don't change existing ones). The What's due rows, the wall screen's set header, the board's wall headings and the calendar's due marks already render `AgeChip` through Step 0's slots, so those screens are not edited.
- Menu entries: none.
- Must not touch: `GymScreen.tsx`, `WallScreen.tsx`, `CalendarScreen.tsx`, `board/`, `admin/`, `ropes/`, `media/`, `live/`, `data/`, any climber screen (the climber map is not tinted in this round).

### Done looks like

- The note records the owner's words as the source, the two thresholds, the half-rotation rule as the plan's call, and whether the exact colours were confirmed from Plastic's web app (with the values) or not.
- `ageTone` returns none under half the rotation, orange from half up to the rotation, red at the rotation and over: on an 8-week wall that is 27 days none, 28 days orange, 55 days orange, 56 days red (unit tests at each boundary).
- What's due, the wall screen's set header, the board's wall headings and the calendar's due marks show the chip in orange and red (nothing under 4 weeks on an 8-week wall), in light and dark, each with the age in words ("5 weeks up"), readable without relying on colour.
- A wall with no rotation (0 weeks) and a wall with nothing up show no age colour.

### Browser check at 390 px

What's due with set dates seeded locally so every step from just set to long overdue appears, the wall screen header, the board heading, the calendar. Then desktop, then dark. Put the screenshot of What's due beside the owner's Plastic screenshot (if one was supplied) in the note.

---

## Track B: live and phone

**What it is for.** The crew's real problem is people not telling each other things. Round 2 only tells you if the board is open. This track tells the setter who needs to know, keeps every screen current, and lets a setter keep working at the wall when the signal drops.

### Start here

| | |
|---|---|
| Base branch | `claude/setter-r3-ropes` (local), **once track R has landed**. Don't start before that: both rework the board and the entry sheet |
| Your branch and worktree | `claude/setter-r3-live`; `git worktree add ../setter-r3-live -b claude/setter-r3-live claude/setter-r3-ropes` |
| Migration | `apps/worker/migrations/0046_setter_notify.sql` (spare: 0052) |
| Read before anything | "What every track must follow" above; `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (What must not happen, the board, "Changed during the build"); `docs/superpowers/specs/2026-12-07-setter-audit.md` Part 2 (the crew's day; its first Must is this track); track R's own plan and report for what changed in the board; `apps/worker/src/push/`, `apps/web/src/push/`; `apps/worker/src/setter/claims.ts`, `day.ts`, `tasks.ts`; `apps/web/src/setter/BoardScreen.tsx`, `board/`, `EntrySheet.tsx`, `ClimbScreen.tsx`, `api.ts` (polling and `rev`) |
| First deliverable | your own task plan, `docs/superpowers/plans/2026-12-0X-setter-r3-live.md` |
| Runs alongside | C, and whichever of A, M, T are still going |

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
- Edits in existing files: `apps/worker/src/setter/claims.ts`, `tasks.ts`, `sets.ts`, `publish.ts`, `day.ts` (one call to `notify` beside each event, and `unread` on the payloads); `apps/worker/src/push/webpush.ts` and `apns.ts` (export what the setter sender needs; no behaviour change, and say so in the PR); `apps/web/src/setter/SetterShell.tsx` (the bell and the offline bar); `apps/web/src/setter/board/*` and `BoardScreen.tsx` (chip tap, filters, off-day prompt); `apps/web/src/setter/EntrySheet.tsx`, `ClimbScreen.tsx` (refresh and queue: this track does edit these two files' save paths; by the time this track starts the other tracks' slot components are in place and untouched); `apps/web/src/setter/WallScreen.tsx` (wrapping the status save for the queue only). A photo upload is never queued offline in this round: the camera button says "No connection. Take it again when you're back online."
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

## Track C: climber-facing and data

**What it is for.** What Plastic gives a gym beyond the setting day: cards on the wall, feedback read by the setters who set the climb, files a manager can take away, and control over what climbers see.

### Start here

| | |
|---|---|
| Base branch | `claude/setter-r3-admin` or `claude/setter-r3-media` (local), whichever has landed first; rebase onto the other, and onto R's first commit (`gradeLabelOf` by kind), as they land |
| Your branch and worktree | `claude/setter-r3-data`; `git worktree add ../setter-r3-data -b claude/setter-r3-data <base>` |
| Migration | `apps/worker/migrations/0047_setter_climber_view.sql` (spare: 0053) |
| Read before anything | "What every track must follow" above; `docs/superpowers/specs/2026-12-07-setter-audit.md` Part 1 §8 to §11 and both gap lists; the shared notes file `setter-history-import.md` in the side-session notes folder (what that session plans for analytics) and "Reports and the history import" below; `apps/worker/src/setter/reports.ts`, `apps/web/src/setter/ReportsScreen.tsx`; `apps/web/src/router.tsx` for the climber deep link a QR should open; the game tables' migrations for `ascents`, `climb_tries`, `climb_scouts`, `reactions`, visits and sessions |
| First deliverable | one message to the `setter-history-import` session agreeing who adds which Reports tab, then your own task plan, `docs/superpowers/plans/2026-12-0X-setter-r3-data.md` |
| Runs alongside | B, and whichever of A, M, T, R are still going |

### Scope

1. **Printable climb tags with a VEKT QR.** The owner on today's tags (2026-12-07): they carry a QR, the grade and the colour; the colour is hard to see; the setter's name is on them but the crew has stopped wanting it on the boulders; a line saying which wall or zone the tag belongs to would make tags easier to tell apart. It is "not a hard definition yet". So:
   - **Default tag:** the grade, large; the colour as a wide solid band in the hold colour **with the colour's name written on it** (so it reads in bad light, in black and white print, and for colour-blind climbers); the QR; and one line naming where it goes ("Comp Wall 15", using the structure name and the wall's shown name). Nothing else.
   - **Off by default, available as toggles:** setter name(s), date set, style, gem. The gym's choice is remembered (one saved setting per gym), so a crew that never prints setter names never sees them.
   - From a wall's current or planned set: choose climbs (default all), a layout (wide, narrow, small), and print through the browser (`@media print`, A4 and Letter, cut marks); no PDF library. A QR generator dependency is allowed (one small, no-network, free library; name it in the PR).
   - The QR opens that climb on VEKT (read `apps/web/src/router.tsx` for the existing deep link to a wall's climb; if there is none, link to the gym map with the wall selected and note it).
   - A tag shows the climb's photo when track M has landed and the climb has one (a toggle, off by default), a route's anchor and lead-only mark when track R has landed, and prints 5.x grades for rope walls.
   - Because the definition isn't settled, the layout lives in one small file with the fields as data, so changing what a tag shows is a small change.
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
- Must not touch: `board/`, `admin/`, `ropes/`, `media/`, `age/`, `live/`, `WallScreen.tsx` (the Cards screen links from the menu and takes a wall as a parameter, so no button is added to the wall screen in this round), anything under `push/`. Exports and reports label grades by wall kind through track R's helper once it is in.

### Done looks like

- Tags for a wall print on one A4 page per the chosen layout in Chrome's print preview. By default each shows only the grade, a colour band with the colour's name on it, the QR and the wall line; no setter name appears unless the gym turned it on. Each QR opens the right place. A black-and-white print preview still tells every colour apart by its name.
- Feedback shows a climb the climbers graded harder than set, with their styles, and "Mine" narrows to the signed-in setter.
- The setting-data CSV opens in a spreadsheet with one header row and the right number of rows for the range; a report CSV matches the rows on screen.
- With "hide grades for 7 days" on, a set published today shows no grade on the climber map and shows it on day 8 (worker test with a moved clock; one look at the climber map in its own context).
- No file or screen in this track contains a climber's name or id.

### Browser check at 390 px

The cards chooser and its print preview (screenshot the preview at A4), the export screen, the Feedback and Engagement tabs with their tables scrolling inside themselves, the "What climbers see" settings. Then desktop, then dark.

---

## Where tracks meet

- **`WallScreen.tsx`, `EntrySheet.tsx`, `ClimbScreen.tsx`, `GymScreen.tsx`, `CalendarScreen.tsx`, the board's wall heading**: Step 0 gives A, R, M and T their own slot components, so none of them edits these files. B, which starts after R, edits the save paths of the entry sheet and the climb editor and wraps the wall screen's status save; R is finished with those files by then and the others never touch them.
- **The board, the checks and the day read** belong to R (T's age chip sits in a slot Step 0 made). B takes them over from R's branch.
- **`SetterShell.tsx`**: A and C add menu entries, B adds the bell and the offline bar. Different parts of the file.
- **Wall settings**: A builds the Walls admin screen; R needs a wall's kind and anchors set. Whichever lands second moves R's small settings sheet into A's screen (a short follow-up).
- **Gym settings**: A builds the settings screen; R's rope default rotation and C's "What climbers see" each add a section to it once both exist; until then each has its own small screen.
- **Wall names**: once A lands, the others show wall names through A's helper. Until then they use `wallLabel` from `api.ts` as today; A keeps that export working.
- **Grade labels**: once R's first commit lands (`gradeLabelOf` by kind), every track rebases onto it; it is deliberately R's first task and is tiny.
- **Age chips elsewhere**: track A's Walls admin list and track C's cards and exports show set age through T's `AgeChip` / `ageTone` once T has landed (one line each, as a follow-up).
- **Notices for new events**: an event from A, R, M, T or C worth telling people about (a wall retired, a photo added to your climb) is a follow-up after B lands, not part of those tracks.

## Blocked on the owner (not in any track)

- **The turnover rule as a number on screen.** The owner's current understanding (2026-12-07): no boulder up longer than 8 weeks; ropes under 12 weeks ideally and 16 at most; a few slow walls are left out. Those limits are now in tracks R, T and A, and What's due already counts walls over their rotation. What is still open, because the owner says it is "still in the workings": whether Momentum measures it per wall or per climb, whether there is a reported figure (for example a share of the gym inside its limit), and what the planned cut in density changes. No extra quota figure is built until that is settled.
- **Plastic's exact age colours (optional).** The steps are the owner's account: none under 4 weeks, orange from 4 to 8, red at 8 and over. The exact hex values aren't recorded anywhere; track T uses VEKT's orange and red and may confirm from Plastic's web app. A screenshot of Plastic's wall list from the owner would settle it at a glance.
- **Turning R2 on (costs money, so not now).** Track M builds and tests against local R2 and finishes with every media control hidden. Enabling R2 in the dashboard, the binding, the remote migration and the deploy are the owner's, in that order, when they decide to pay for it.
- **Anything else that needs billing.** None is known. Track B's push uses the existing free web push and APNs code; APNs on a real iPhone needs the Apple developer account the iOS work already lists as the owner's. If any track meets a paid requirement it stops that task and lists it here.
- **Three small rope questions** (track R asks them when it starts; none blocks it): how lead-only routes are chosen and whether they count against the spread target; how many routes a rope setting day usually covers; whether a setter ever takes more than one pair. The main design (2 routes each, on one anchor or across two neighbours, the colour rules) is the owner's own account, quoted in track R.
- **A comment card and rating from climbers.** Track C shows what climbers already give. Letting a climber leave a comment or stars on a climb is a climber-app feature, owned by the climber side.
- **A wall drawing tool and editing the gym map.** Track A adds a wall by tapping its line. Tracing shapes, pads and 3D parts in the app stays a developer job for now.
- **Whether climbers see set age or setter photos.** Both are stored so they could be shown; neither is shown to climbers in this round.
- **Going live.** Switching a gym off Plastic (`run_by_vekt`) stops Plastic updates for that gym and needs the remote migrations 0035 to 0047. Only on the owner's yes.

## Not in round 3 (later, by choice)

Setter tag groups beyond VEKT's 18 skills and custom tags; a viewer role; projected gym spread after a reset on the plan; recurring tasks and comments on calendar days; "last chance to climb" messages; automated monthly report emails; public map embed; gym info menu and news; challenges; a socket-based board (only if 4-second refresh proves too slow in real use); Google and Apple sign-in on the setter page.
