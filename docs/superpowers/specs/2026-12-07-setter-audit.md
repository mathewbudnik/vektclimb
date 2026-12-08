# Setter tool audit: what was built against Plastic, other apps and the crew's day

2026-12-07. Two agents read the code of rounds 1 and 2 (before the final fix pass) and compared it, feature by feature, with the Plastic inventory (`2026-12-06-plastic-audit.md` and `2026-12-06-plastic-map.md` on branch `claude/setter-backend-ae44b1`), the research on other setting apps (`2026-12-06-setter-apps-research.md`) and the owner's account of a setting day. Nothing was run; verdicts come from reading code and screenshots. Items the fix pass has since closed are listed at the end.

---

# Part 1: against Plastic


2026-12-07. Read-only check of the code on branch `claude/setter-r2-1-due` against `plastic-audit.md` and `plastic-map.md`. Every status below comes from the code, not from the design docs. Nothing was run; screenshots were not opened, so phone behaviour is judged from the code (touch sizes, layout classes), not seen.

Paths are relative to the repo root. `W` = `apps/web/src/setter/`, `A` = `apps/worker/src/setter/`, `S` = `packages/shared/src/`.

Out of scope, as briefed, and not counted as gaps: rope features (anchors, lead/top-rope, strip by anchor), Plastic's outdoor/guidebook pages, Plastic billing.

## Summary

Inventory rows in sections 1-11: 44.

| | Built | Partly built | Not built |
|---|---|---|---|
| Sections 1-11 | 17 | 14 | 13 |
| Owner's complaints (6) | 5 | 1 | 0 |
| "Later" ideas in plastic-map.md (see its table; "mostly" counted as partly) | 6 | 8 | 3 |
| Phone-weakness items (5) | 2 | 0 | 3 |

Round 1 + 2 cover the setting flow well: invite-only accounts, colours, wall list, reset/fill-in/publish, strip by selection/colour/tag, plan-the-day, a claim-based live board, one-sheet climb entry, targets, tasks, calendar and three reports. Most of what is missing is gym admin, climb media, printing, exports and climber-facing settings.

Five most important gaps for a working crew, in order:

1. **A head setter cannot hand a named setter their boulders.** The owner said the head setter either hands out boulders and colours or leaves a blank slate. VEKT only does the blank slate (setters claim a stretch, then take slots; an admin can only release someone else's hold). `A/claims.ts` has no "assign to" route; `W/AssignmentScreen.tsx` is a read-only list. Without it a head setter cannot run a day the way they do now.
2. **No way to add or edit walls, or edit gym settings.** There is no create/rename/delete wall, no gym name/timezone/address edit, no editor for the gym's staleness threshold (`setter_gyms.stale_weeks` has no write route; only per-wall rotation and stretch size are editable, `A/due.ts`), and colours cannot be removed (`A/colors.ts` has no delete/retire; `retired_at` is read but never set). A gym that changes its walls needs a developer.
3. **The count grid stops at V10.** `W/CountGrid.tsx` shows V0-V10, and V11+ only if the counts already hold them, so a setter cannot plan a V11 or V12 from scratch; Silver Street data in plastic-map.md runs to V12. Also `W/ResetScreen.tsx` `countsOf` folds every grade above V10 into V10 on "Use current set counts", which silently changes the plan.
4. **A set cannot be edited or deleted once made, and bulk edit is thin.** No route changes a set's name, notes or date (a pending set's date moves only through Plan the day), and the only delete of a set is unticking a wall in Plan the day while nothing is claimed (`A/day.ts`). Bulk actions are tag, strip and delete only (`W/WallScreen.tsx`); no bulk status, colour, grade or setter. A mistake in a reset has no clean fix.
5. **No climb photo, set photo or printable climb cards.** Plastic setters photograph the set and hang a card (with a QR) at each climb start. Nothing in `W/` or `A/` handles photos, video, printing or QR. Climbers at the wall get no card, and the crew has no record photo of a finished set.

Also high on the list but ranked below these: no offline mode at the wall, no setter push, Plastic-style tag groups (start, finish, footwork, boldness, custom tags), a "Hide completed" filter, and gym-side engagement/comment reports with export.

## Feature by feature

### 1. Accounts, roles and permissions

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Sign-up and sign-in | Partly | `W/SignIn.tsx`, `A/staff.ts` (`/me`) | Emailed 6-digit code only, invite-only (matches the owner's account). No password, no Google/Apple on the setter sign-in page, no profile/nickname/photo screen. |
| Roles per gym | Partly | `A/staff.ts`, `A/access.ts`, `W/UsersScreen.tsx`, `S/setter.ts` (`SetterRoleSchema`) | Two roles only: admin, setter. No viewer, event coordinator, moderator, contributor. Add by email, remove, and "can't remove yourself" are built. Changing a role works only by re-adding the same email (upsert); there is no edit control. Owners (`OWNER_EMAILS`) act as admin everywhere. |
| What each role may do | Built | `A/access.ts` (`requireStaff(c, gym, 'admin')`) | VEKT's own rule: admin-only for Users, Colours, Targets, wall settings, adopt; setters do everything else. Matches plastic-map section 6. |
| Multi-gym setters | Built | `A/staff.ts` `/me`, `W/SignIn.tsx` gym list, `W/SetterShell.tsx` "Switch gym" | No stored default gym. |

### 2. Gyms, areas, walls and sections

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Gym settings | Partly | `A/gym.ts`, `A/due.ts`, `A/targets.ts`, `A/adopt.ts` | Built: run-by-VEKT switch (adopt), per-wall rotation weeks and stretch size, gym grade targets. Missing: name, nickname, website, address, timezone, photos, member size, grading system, staleness threshold (gym default 8 is not editable), feature toggles, delete gym. |
| Walls | Not built | `A/wall.ts` is read-only (`GET /walls/:id`) | No create, rename, delete, change group, or order. Walls come from the Plastic sync / VEKT geometry. |
| Drawing a wall | Not built | none | No tracing, lanes or crop. Listed as "Later" in plastic-map 3.7; the setter app only draws existing outlines (`W/WallView3D.tsx`). |
| Gym map | Partly | `W/WallView3D.tsx`, `A/wall.ts` (polyline, zone, pads, parts) | Each wall shows in the climber map's 3D drawing, and tapping places a climb. No gym-wide map screen inside the setter app, no layers editor, no public embed. |

### 3. Creating and editing climbs

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Create a climb | Built | `A/sets.ts` (`POST /walls/:id/sets`, `/sets/:id/fill`), `A/day.ts` (plan), `W/ResetScreen.tsx`, `W/PlanScreen.tsx` | Climbs are made in bulk from a colour x grade grid (grid limited to V10, see gap 3). `POST /climbs` (one climb) exists in `A/sets.ts` but no screen calls it. |
| Edit a climb | Partly | `A/climbs.ts` (`PUT /climbs/:id`), `W/ClimbScreen.tsx`, `S/setter.ts` `ClimbEditSchema` | Built: colour, grade, status, several setters, style tags, risk/intensity/complexity, notes, name, points, gem, benchmark, date set, spot. Missing: photo, video, competition categories, guest setter name, solo/collab, lead-only, anchor (rope). Grades are V0-V17 only. |
| Position on the wall | Built | `W/EntrySheet.tsx`, `W/ClimbScreen.tsx` (`onPick`), `W/WallView3D.tsx`, `A/publish.ts` | Tap the wall or floor; saved with the done tap. Unplaced climbs are spread along the wall line at publish. Not tried on a real iOS device. |
| Bulk edit | Partly | `W/WallScreen.tsx` (Select: Tag / Strip / Delete), `A/climbs.ts` (`POST /climbs/tag`) | Tag, strip, delete only. No bulk status, colour, grade, setter or date. Bulk delete is one DELETE call per climb (no atomic bulk delete). |
| Climb status | Partly | `S/setter.ts` (`SETTER_STATUS`, `STATUS_NAMES`), `W/ClimbScreen.tsx`, `W/WallScreen.tsx` (sort by status) | Numbers 1-7 kept, 2-4 shown as "Status 2/3/4". No "Hide completed" filter. Status is set in the full editor or by Done in the sheet; there is no one-tap status change from the list. |
| Photos and video | Not built | none (no match for photo/video/camera in `W/` or `A/`) | Climb photo, climb video, set photo ("Add Photo of the WallSet"). |
| Tags | Partly | `S/setter.ts` (`SETTER_TAGS` = VEKT's 18 skills), `W/StyleChips.tsx`, `W/TagSheet.tsx` | Only terrain, holds and movement tags (the climbers' DNA skills). No start, finish, footwork, conditions, boldness groups and no custom tags with icons. |
| Climb placards | Not built | none | No print layouts, no QR card. |

### 4. Publishing

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Pending set, then publish | Built | `A/sets.ts` (`/publish`), `A/publish.ts`, `W/WallScreen.tsx` | Also "Publish the N finished" (drops unfinished slots). One pending set per wall. |
| Real-time updates | Partly | `W/api.ts` (day re-read every 4 s, 204 when `rev` unchanged), `A/day.ts` | Board is polled, not pushed. Wall list and climb screens do not refresh live; they rely on version checks (409) at save. |
| New-set notifications | Built | `A/publish.ts` -> `startNewSet`/`endSetAndBank` in `apps/worker/src/sets/lifecycle.ts` (calls `notifyRoom`) | Not checked end to end for push/inbox. |

### 5. Stripping, retiring and wall resets

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Full reset | Built | `W/ResetScreen.tsx`, `A/sets.ts` | Name, date, notes, colour x grade grid, "Use current set counts", pending or Set now. Bug: current-counts folds V11+ into V10; grid has no V11+ column. |
| Fill-in set | Built | `W/ResetScreen.tsx?mode=fill`, `A/sets.ts` (`/sets/:id/fill`) | Works on pending or current set. |
| Strip climbs | Built | `A/strip.ts`, `W/WallScreen.tsx` | Selected, by colour, by tag. Strip by anchor is rope-only. When the last live climb goes, the set ends and banks (`endSetAndBank`). |
| Delete a climb or set | Partly | `A/strip.ts` (`DELETE /climbs/:id`), `A/day.ts` | Climb delete built (soft delete, `deleted_at`). No delete for a current or past set; a pending set is removed only by unticking its wall in Plan the day while nothing is claimed. |
| Staleness | Partly | `A/due.ts`, `W/GymScreen.tsx`, `W/due.ts` | "What's due" orders walls by days over a per-wall rotation, falling back to a gym default. Gym default not editable (no route). Single value, not per climb type (fine for bouldering-only). |

### 6. Set schedule and planning

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Set dates | Built | `A/assignment.ts` (`/set-dates`, `/assignment`), `W/AssignmentScreen.tsx`, `W/CalendarScreen.tsx`, `A/tasks.ts` (`/calendar`) | Assignment screen is read-only. |
| Future set dates | Built | `W/PlanScreen.tsx` (`?date=`), `A/day.ts` | Plan any date; no Enterprise gate. |
| Setting rotation targets | Built | `A/due.ts`, `S/setter.ts` `SetterDueSchema` | Per-wall weeks, "N over" count. |

### 7. Setter assignment and workload

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Setters on a climb | Built | `S/setter.ts` (`setterIds`), `W/ClimbScreen.tsx`, `A/claims.ts` (take sets the holder) | In a pending set the holder is always kept as a setter. No guest setter name. |
| Assignments | Partly | `W/AssignmentScreen.tsx`, `W/board/*`, `A/claims.ts` | The day board does claim-don't-overwrite (server refuses a second claim). Missing: head setter assigning slots or colours to a named setter, and the "blank slate vs pre-assigned" choice. Admin can only release others' holds. |
| Setter productivity | Partly | `A/reports.ts` (`/reports/setters`), `W/ReportsScreen.tsx` | Per setter: climbs, sets, gems, grade spread, top styles, date range. Missing: walls set, average climbs per set, most-set colour, per-setter colour spread, tag-group filters, multi-gym. |

### 8. Grade distribution and other analytics

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Grade targets | Built | `A/targets.ts`, `A/due.ts` (wall override), `W/TargetsScreen.tsx`, `S/setterTargets.ts` | Gym and per wall. |
| Current distribution | Built | `A/reports.ts` (`/reports/spread`), `W/ReportsScreen.tsx`, `W/SpreadChart.tsx` | Grade, colour, style, per wall, against target. Plan the day shows the planned climbs against target, but only the walls being planned, not the gym's projected spread after the reset (`W/plan.ts` `spread`). |
| Engagement reports | Not built | none | Active users, sessions, ascents by grade, videos, gender/height breakdowns, 12-month view, PDF/JPEG/CSV. |
| Climb-level activity | Partly | `A/reports.ts` (`/reports/climbs`), `W/ReportsScreen.tsx` | Sends, tries, consensus grade, stiffness, age, setters, quick filters (untried, harder, easier). Missing: viewers, ratings, video count, comment count, roll-up per wall or setter. |
| Automated reports | Not built | none | Monthly emails. |

### 9. Climber feedback and grades

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Comments and ratings | Not built | none | No setter view of climber comments/ratings, no CSV. |
| Community grade | Built | `A/reports.ts` (`consensus`, `stiffness`), `W/reports.ts` (`stiffnessLabel`) | Reads the climber consensus VEKT already locks. |
| Hide grades or setters | Not built | none | Hide grades for N days, hide setter names, private gym code. |

### 10. How Plastic feeds Kaya and other apps

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Kaya reads same database | Built | `A/publish.ts` writes the game's `climbs`/`sets` via `startNewSet`; `A/mirror.ts` keeps live tags/colour in step | The climber map reads the same tables, so a published set is live. Gem, benchmark, name, notes, points stay setter-side only. |
| Gym info menu | Not built | none | |
| News posts | Not built | none | |
| Challenges and leagues | Not built | none | Out of the rebuild scope in plastic-map section 5; VEKT's game covers some of it. |
| Public map embed | Not built | none | |

### 11. Exports

| Feature | Status | Proof | What's missing |
|---|---|---|---|
| Data export | Not built | none (no csv/export in `A/` or `W/`) | Setting-data CSV between two dates, comments CSV, report PDF/JPEG. |

### Weakness: Plastic on a phone

| Item | Status | Proof | What's missing |
|---|---|---|---|
| Phone-first layout | Built | `W/SetterShell.tsx`, `W/fields.tsx` (`min-h-11` targets, 16 px inputs), `W/Sheet.tsx`; screenshots exist under `docs/screenshots/setter-r2/` | Not opened or tested on a device here. |
| One-thumb flow (pick, place, tag, done) | Built | `W/EntrySheet.tsx`, `W/board/PoolSheet.tsx` | |
| Offline use at the wall | Not built | no service worker or queue for setter writes | A save on bad signal just fails ("That didn't save"). |
| Camera shortcut for set photos | Not built | none | Tied to the missing photos. |
| Push to setters | Not built | none in `W/` or `A/` | Climber push exists elsewhere; nothing tells a setter a slot was released or a task assigned. |

The Capacitor iOS shell is separate work and not part of this code; not verified.

## The owner's complaints

| Complaint | Addressed? | How / what's left |
|---|---|---|
| 1. Tab after tab (picking styles etc.) | Yes | `W/EntrySheet.tsx`: tap the spot, tap style chips, Done in one save, extras under "More". Bulk tag from the wall list (`A/climbs.ts`). Left: the full editor `W/ClimbScreen.tsx` is still one long form; tags limited to 18 skills. |
| 2. Breaks when several setters work at once | Yes | Every climb save carries `version`; the second saver gets 409 (`A/climbs.ts`). Stretch claims and slot takes are single conditional statements backed by a primary key and a unique index (`A/claims.ts`). Bulk tag reports `stale`/`not_yours` per climb. Left: wall and climb screens aren't live (board polls every 4 s only); Plan-the-day save is all-or-nothing and refuses to remove taken slots (by design). |
| 3. Placing dots needs a computer | Yes in code, unverified on iOS | Tap on the 3D wall or floor inside the sheet (`W/EntrySheet.tsx`, `W/WallView3D.tsx`). Left: needs a real iPhone check; there is no nudge/drag, only re-tap. |
| 4. Zones split up | Yes | `W/BoardScreen.tsx` (day board with every wall), `W/PlanScreen.tsx` (plan several walls in one go), `W/AssignmentScreen.tsx` (all sets for a date), Today card on `W/GymScreen.tsx`. |
| 5. Crew can't see each other's picks | Yes | Stretch holders and slot holders on the board, `W/board/Hands.tsx` (everyone's hand), Today card lists setters. Left: no filter by setter or by colour on the board. |
| 6. Setter flow inefficient; analytics and bell charts must stay | Flow: yes. Analytics: partly | Flow is the claim/take/finish path above. Bell curve vs targets is in Plan, Targets and the Spread report. Left: Plastic's engagement reports, comments and exports (section 8-9, 11) are not built. |
| Accounts invite-only, run by gym admin | Yes | `A/staff.ts`, `W/UsersScreen.tsx`. |
| Assignments page; head setter hands out or leaves blank | Partly | Blank slate yes; head-setter hand-out no (gap 1). |

## "Later" ideas in plastic-map.md

| Later idea | Delivered? | Proof / note |
|---|---|---|
| 3.1 App opens on Today; gym overview becomes a manager screen | Partly | `W/GymScreen.tsx` opens on What's due with a Today card on top and "Plan a day"; there is no manager gym-overview with stats, exports, placards. |
| 3.2 Wall is a section of one live board; map zooms to a wall | Partly | Day board lists stretches per wall; each wall screen has its own 3D view. No single map you tap to zoom. |
| 3.3 Today board: slots, claim, second claim refused, live, head setter can pre-assign or leave open | Mostly | Claims, refusal, 4 s live update: built. Pre-assign: not built. |
| 3.4 Plan the day once, grids pre-filled from what's coming down, live projected spread | Mostly | `W/PlanScreen.tsx`, `prefillOf`. Projected spread covers planned walls only. V11+ cannot be planned. |
| 3.5 One bottom sheet, spot + chips + Done; more under "More"; bulk edit stays | Mostly | `W/EntrySheet.tsx`. Bulk edit limited (see section 3). |
| 3.6 One map, filters and spread on top | Not built | No map filters by colour/grade/setter/status. |
| 3.7 Map and wall editors | Not built | Still "Later" in the doc. |
| 3.8 Setters page, manager screen | Built (partly) | Reports > Setters tab. |
| 3.9 Reports, bell charts | Partly | Three tabs; no Full/Automated, no export. |
| 3.10 Settings in order: Users, Colours, Targets, Tags, Placards, climber-view, Gym | Partly | Users, Colours, Targets done; Tags, Placards, climber-view (hide grades), Gym not. |
| Day: plan several zones in one go | Built | `W/PlanScreen.tsx`. |
| Day: assign by dragging setters onto climbs | Not built | Replaced by claim; no admin assign. |
| Day: server refuses a second claim | Built | `A/claims.ts`. |
| Day: all zones on one screen; one sheet; QR code on the card | Built / Built / Not built | Board, EntrySheet; no cards or QR. |

Round 2 also added things Plastic has no row for: neighbour/duplicate/hand warnings (`S/setterChecks.ts`), colour families and clash pairs (`A/colors.ts`), tasks and days off with calendar conflicts (`A/tasks.ts`, `W/CalendarScreen.tsx`), stretch size. These are extras, not gaps.

## Gap list for a next round

### Must (a crew can't do its job without it)

- Add "assign to setter" for slots and stretches in the day board, admin-only, with the existing refuse-second-claim rule (`A/claims.ts`, `W/board/*`).
- Add wall create / rename / reorder / delete and a gym settings screen (name, timezone, address, staleness weeks default) with write routes in `A/gym.ts` and `A/wall.ts`.
- Add colour retire/delete (set `retired_at`) with a guard for colours in live or pending climbs (`A/colors.ts`, `W/ColorsScreen.tsx`).
- Extend `W/CountGrid.tsx` to V11 and above (up to V17) and fix `W/ResetScreen.tsx` `countsOf` so V11+ is not folded into V10.
- Add edit set (name, notes, date) and delete set (pending, and a mistaken current/past set with an admin confirm) routes and buttons (`A/sets.ts`, `W/WallScreen.tsx`).
- Add a "Hide completed" filter and a one-tap status change on the wall list (`W/WallScreen.tsx`).
- Make the wall and climb screens refresh when the day's revision changes, or poll them like the board (`W/api.ts`).

### Should

- Climb photo, climb video and set photo: upload, store and show (needs R2; owner has parked R2 for beta video, so this waits on that call).
- Printable climb cards with VEKT QR (wide, narrow, small layouts; toggles for colour, gem, setters, date, tags).
- Bulk edit beyond tag/strip/delete: status, colour, grade, setters, date (one atomic route, not a client loop); make bulk delete atomic.
- Setter tag groups from Plastic (start, finish, footwork, boldness, conditions) and custom tags with a gym-level tag list (`S/setter.ts` `SETTER_TAGS`, `W/StyleChips.tsx`).
- Role edit control on `W/UsersScreen.tsx`; consider a viewer role.
- Show the gym's projected spread after a reset (planned walls plus untouched live walls) in Plan the day (`W/plan.ts`).
- Offline queue for climb saves at the wall, with a clear "saved on this phone" state.
- Setter push/inbox: slot released, task assigned, day published.
- Setters report: walls set, average climbs per set, most-set colour, colour spread per setter, filters by tag group.
- Climbs report: roll-up per wall and per setter; a link from a climb row to its climb editor.
- Comments and ratings view for setters (read climber feedback on their climbs), with CSV.
- CSV export of setting data between two dates, and CSV/PDF of the reports.
- Climber-view settings: hide grades for N days or forever, hide setter names (needs a climber-side flag).
- Add-one-climb button using the existing `POST /climbs` route.
- Filter the day board by setter and by colour.
- Google/Apple sign-in on the setter page; a default gym per setter.

### Later

- Wall drawing / trace tool and gym map layers editor (Plastic 3.7).
- Setter-app gym map as the one board, with filters and tap-to-zoom (Plastic 3.6).
- Manager gym overview with stats and placard printing (Plastic 3.1).
- Engagement reports: active users, sessions, ascents by grade, gender/height breakdowns, 12-month view (Enterprise report in Plastic).
- Automated monthly report emails (Enterprise).
- Public map embed for the gym website.
- Gym info menu and news posts for climbers.
- Challenges (Enterprise; owner said not rebuilt).
- Guest setter name, solo/collab, competition categories (comp-specific).
- Rope-only: anchors, lead/top-rope, strip by anchor, rope grades (out of scope at Silver Street).

---

# Part 2: against other apps and the crew's workflow


Read-only audit. Every verdict cites code in `apps/web/src/setter/`, `apps/worker/src/setter/` or `packages/shared/src/`; screenshots are in `docs/screenshots/setter-r2/`. Nothing was run, so "works" means "the code does it", not "seen working today". The stage 3 screenshots do show the board, pool sheet and warnings working.

## Summary

The five shortfalls that matter most for the crew's day, in order:

1. **Nobody is told unless the board is open.** The board refetches every 4 seconds only while the tab is visible (`api.ts:123-124`, `refetchIntervalInBackground: false`), and nothing is pushed anywhere (no push or notification code in `apps/web/src/setter`). The crew's problem is people walking to the hold room without talking; a green-next-to-red warning that appears on a phone in a pocket does not fix that.
2. **No quota or turnover number anywhere.** The owner said the gyms have a quota and turnover requirements. The app has "N walls over" (`due.ts:94`) and per-setter counts, and nothing that says "12 of 20 walls reset this quarter".
3. **The head setter cannot hand out zones.** Claiming is self-service only (`claims.ts`, `claim` inserts `me.staffId`); an admin can release anyone's stretch but not assign one. On the whiteboard the head setter writes who gets which section; here the first phone to tap wins, which is the "last person gets what's left" problem moved to a race.
4. **Publish has no guard against other setters' work.** Any staff member can publish a wall (`sets.ts:107-120`, `requireStaff` with no holder check), and "Publish the N finished" soft-deletes every unfinished climb in the set, including slots another setter holds (`publish.ts`, `UPDATE ... SET deleted_at ... status < 5`). The board has no publish button and no link to the wall screen, so it is also 4 screens away.
5. **The calendar looks backwards, not forwards.** It shows set dates, days off and task due dates (`tasks.ts` calendar route) but never projects when a wall comes due from its rotation. "What's due next month" is only answerable by reading the What's due list's "N days left" for each wall. No planner timeline, no auto-created strip tasks.

Smaller but real: the bad-remainder warning misses the owner's own example (V0, V1, V2, V3), see the table below; board chips are colour dots with no visible colour name, which is the wrong choice for a tool meant to help colour-blind climbers and setters.

## The setting day, step by step

Verdict key: OK = works as the owner described; Friction = works, with the named friction; Missing.

| Step | Verdict | Proof | Friction or gap |
|---|---|---|---|
| 1. See what's due | OK | `GymScreen.tsx`, `due.ts` (worker): list ordered by days left, "N days over / left / No rotation / Nothing up". `requireStaff` with no admin, so any setter sees it (`due.ts:47`) | Sorted by days left, not by oldest; age is shown in the row text. No quota. "Edit" (rotation) is admin only. "Nothing up" with "0 climbs" reads like a bug, not "empty wall" |
| 2. Plan the day's walls and spread | OK | `PlanScreen.tsx`: tick walls (overdue first, `order` from the due list), colour x grade grid pre-filled from the live set (`plan.ts prefillOf`), bell-curve chart with target over it, warnings list, Save | Any setter can plan and overwrite the day. Date defaults to the phone's date (`today()` in `PlanScreen.tsx`), the server uses the gym's zone. Two ways to plan one wall: this and round 1's Reset screen, which refuses when a pending set exists (`ResetScreen.tsx:52`). The plan carries no setters and no zones: it says how many of each colour and grade, not who sets what |
| 3. Open the board | Friction | `BoardScreen.tsx`; sidebar "Today's board" (`SetterShell.tsx`) or the Today card on What's due (`GymScreen.tsx TodayCard`) | On a phone the board has a back arrow instead of the menu button (`SetterShell.tsx`: menu only when no `back`), so Tasks or Calendar from the board is back, menu, item. If nothing is planned today it says so and offers "Plan this day" |
| 4. Claim a stretch | Friction | `WallBoard.tsx` "Claim" button, `claims.ts` `INSERT ... ON CONFLICT DO NOTHING` (race-safe) | Stretches are numbered "1 · open", "2 · open" with no link to a physical place on the wall: the board has no wall drawing, so "stretch 2" means nothing at the wall unless the crew agrees what it means. Claiming ignores days off. Nobody can assign a stretch to another setter |
| 5. Take four slots, each with a style | OK | `+` then slot then style chip = 3 taps per slot (`WallBoard.tsx`, `PoolSheet.tsx`); 6 holds + 6 movement chips, or "Place without a style" | Place is chosen before the slot, which is right for left-to-right. Pool sheet rows show colour name and the first warning ("and N more"). With a busy neighbour every row warns the same thing (stage3 `04-b-pool-sheet-warns.png`, all 8 rows flagged), so the "!" stops telling slots apart |
| 6a. Warned about a neighbour's colour | Friction | `setterChecks.ts` `same-colour-neighbour`, `clash-neighbour` (red/green), `family-neighbour`; `board.ts wouldWarn` shows it in the pool sheet before the pick | Works across stretch boundaries and across walls of one structure. Both setters are named in the text ("Sam's red V4 is next to your green V3", reader-specific) and both see it on the board, but only if they have the board open. Only red/green is seeded as a clash (spec); purple/blue and red/pink are left to the family rule |
| 6b. Warned about a duplicate on the structure | OK | `duplicate` in `checkDay`, grouped on `structure|colour|grade`, counts live climbs on walls not being reset (`day.ts daySlots`) | Shown at plan time and under "Across the set" on the board; the pick sheet does not repeat it (it is already there). Text names walls: "Two black V7s on Geo (Geo 20 and Geo 21)" |
| 6c. Warned about a lopsided hand | Friction | `hand-repeat` (same grade or colour twice in one stretch), `hand-bunched` (full stretch spanning fewer than 4 grades), `bad-remainder` | `hand-bunched` fires only once the stretch is full. `bad-remainder` needs a pool of 2 or more slots spanning under 3 (`CHECK_LIMITS`, `setterChecks.ts:36`): the owner's example V0,V1,V2,V3 spans exactly 3 and does not fire; V0,V1,V2 does (`setterChecks.test.ts:164`). The Hands list shows grades only ("2·3·6"), no colours and no "V" |
| 6d. Warned about a same-style cluster | Partly | `style-cluster`: 3+ of one grade sharing a holds or movement tag, across the day | Not predictive: `wouldWarn` clones the slot with its stretch and place but not the style tag being chosen (`board.ts wouldWarn`), so the warning appears after the chip is tapped, not on it. Only counts slots that have a tag; styles are optional at pick |
| 7. Finish each climb at the wall | Friction | `EntrySheet.tsx`: tap the wall for the spot, tap chips, Done. `entry.ts doneEdit` sets status Complete | From the board: own chip, then the slot-actions sheet, then "Finish", then the entry sheet: at least 5 taps for the common action (chip, Finish, spot, style, Done). Tapping another setter's chip opens the entry sheet read-only. Done does not require a spot; unspotted climbs are spread evenly along the wall at publish (`publish.ts spread`), so a skipped spot becomes a wrong spot |
| 8. Publish | Friction | `WallScreen.tsx publish()` (all, or "Publish the N finished"), `publish.ts` | Reached only from the wall screen: board back arrow, What's due, wall row, the pending set, Publish, browser `window.confirm`. Any staff member can do it for any wall, and it ignores slots others still hold (see Summary 4). Confirm text says what comes off the climber map, which is good |
| 9. See it on the calendar and reports | Friction | `CalendarScreen.tsx` (set dates, off days, tasks, conflicts "Jared is off but holds 4 slots"), `ReportsScreen.tsx` (Setters, Spread, Climbs tabs) | Calendar shows when a wall was set, not when it is next due. Reports have per-setter counts and the gym spread against target, nothing on turnover. Published walls stay on the board marked Live (`WallBoard.tsx`) |

## The owner's words

| Quote | Does the app do it | Shortfall |
|---|---|---|
| "Everybody gets 4 climbs apiece" | Yes. Stretch size defaults to 4 (`due.ts DEFAULT_STRETCH`), per-wall setting 1 to 12; one stretch is one setter's hand | A setter can hold several stretches and nothing limits it (spec says so on purpose). Nothing makes sure every setter ends up with one |
| "4 different grades, different colors" | Yes. `hand-repeat` flags a repeated grade or colour in one stretch; `hand-bunched` flags a full hand that spans fewer than 4 grades | Hand is checked per stretch only; a setter with two stretches gets two independent checks. Bunching only at full |
| "They can't have matching colors to the left and right of them" | Yes. `same-colour-neighbour`, including across stretch and wall boundaries (`setterChecks.ts` neighbour pairs) | Needs the neighbour to be placed already. If the next stretch is empty, the warning only appears when it is filled, and then it is the later picker's pick sheet that warns, not the earlier setter's |
| "Things like orange and pink and red shouldn't be near each other. Warm, cold is generally the idea." | Yes. `family-neighbour`: two neighbours both warm or both cool; `familyOfName` puts red, orange, yellow, pink warm and green, blue, purple, teal cool | Default families come from name substrings. A colour called "Lime", "Mint", "Navy" or "Gold" is neutral and never warned. Families are editable in Colours, but that screen is admin only. A warm/cold alternation is not checked across a whole hand, only pair by pair |
| "With black being an exception" | Partly. Black is `neutral`, so it never trips the family rule (`setterChecks.test.ts:43,107`) | Black next to black still fires `same-colour-neighbour`, two blacks in one hand fire `hand-repeat`, and two black V7s on a structure fire `duplicate` (stage3 `board-phone.png`). Probably right, but "exception" is narrower than it sounds |
| "Thinking about color blindness, red-green... we should give them warnings" | Yes for red/green. `clash-neighbour` uses `setter_color_clashes`, seeded red/green (spec table, `colors.ts listClashes`) | Only neighbours: red and green three places apart are not flagged. Warning text says "hard to tell apart" with no reason; setters cannot see the clash list (admin only). Board chips show the colour as a dot only (`SlotChip.tsx`, `Swatch.tsx` aria-label only), no visible name, which is hard for a colour-blind setter; names appear only in the pool sheet |
| "if I have a green and someone to my right has a red, that should be communicated to those setters" | Partly. The warning has both `staffIds` and text that says "your" for the reader and the other name for the other setter (`setterChecks.ts climbName`). Both see it on the board and both chips get the dot | "Communicated" is pull, not push: no notification, and polling stops when the tab is hidden. The board does not filter to "warnings about me" |
| "Everybody gets a particular zone, a section of 4 boulders, and just set left to right" | Partly. Stretch = section of 4, places are left to right, move left/right in slot actions | The head setter cannot assign (self-claim only, `claims.ts`). "Stretch 3" is not tied to a place on the wall; the crew's word is zone, the app's is stretch |
| "we've been using a whiteboard and writing down what grade and what color for the gym spread... trying to fill a bell curve" | Yes. Plan screen chart with the target drawn over it and "N short at V3" lines (`SpreadChart.tsx`, `setterTargets.ts gaps`); board header repeats it | The chart has no V labels or units on the phone board (`board-phone.png`). Target view and edit are admin only (`TargetsScreen.tsx:146`), though the numbers shown on the plan come to everyone |
| "people will not communicate, walk to the hold room, not say what grade or what color they're doing" | Partly. Claims and the pool are visible to everyone at a glance; nobody can take a slot someone holds (server-refused) | Depends on the phone being open on the board. A taken slot elsewhere shows within 4 seconds only if the board tab is visible |
| "Different walls have different rotations. The top out boulder has a much slower rotation... speed wall almost several year long rotation" | Yes. Per-wall `rotation_weeks`, 0 = no rotation, up to 520 weeks (`GymScreen.tsx` validation) | Set by admins only (Edit button). No grouping by wall type |
| "a tracker that quickly shows what's due next, what's the oldest" | Yes, mostly. What's due sorts by days left, shows age ("66 days up") and "N days over" in red | Sorted by deadline, not by age, so the oldest wall can sit below a younger wall with a shorter rotation. No forward calendar of due dates |
| "we have a quota and have to hit certain turnover requirements" | No | No quota number, no "walls reset this period", no turnover report. The spec deferred it until the owner says how Momentum measures it |
| "an all-in-all tracker that allows any of the setters to look at: this is the assignment, this is the wall, this is what needs to be done" | Mostly. Any staff can open What's due (`due.ts:47`), Assignment (`assignment.ts:29,37`), Tasks, Calendar and Reports (all `requireStaff` without admin) | Three screens hold pieces (What's due, Board, Assignment) with three names. "This is what needs to be done" is split between the due list (walls) and Tasks (strip, wash, inspect), and the two are not linked: saving a plan creates no strip task |

## Other apps' features

| Feature | App | Status | Proof |
|---|---|---|---|
| Colour counts per wall, pending sets, set dates | Plastic / Kaya | Built | `CountGrid.tsx`, `ResetScreen.tsx`, `setter_sets` pending status, `GymScreen.tsx` pending badge |
| Grade targets and current distribution | Plastic / Kaya | Built | `TargetsScreen.tsx`, `setterTargets.ts`, Reports Spread tab (`ReportsScreen.tsx`) |
| Assignment page | Plastic / Kaya | Built | `AssignmentScreen.tsx`: set date picker, every climb with setters and status |
| Two setters overwriting each other (gap in Plastic) | Plastic / Kaya | Built better | Claims are conditional statements (`claims.ts takeStatement`); stale saves return 409 (`climbs.ts`) |
| Plan future sets by zone or circuit | Griptonite | Partly | Plan a day covers one date per call (`PlanScreen.tsx`, `day.ts`); no multi-week plan, no circuits, "what gets stripped" is implicit in publish |
| Calendar | Griptonite | Partly | `CalendarScreen.tsx`: month grid of set dates, off days, tasks due; nothing projected from rotation |
| Grade spread balance, alert when a zone misses target | Griptonite | Built | `setterTargets.ts gaps` ("2 short at V3") shown by `GapLines` on Plan (gym and per-wall target), Board header and Reports. Text only: nothing pushes it and the due list does not show it |
| Style distribution chart | Griptonite | Partly | Reports Spread "By style" is a ranked list of live-climb counts (`ReportsScreen.tsx` SpreadTab), not a chart, not per grade or wall. The planning-time `style-cluster` warning covers the other half |
| Live sync across the team | Griptonite | Built (polling) | `useSetterDay` refetch 4 s, `rev` 204 shortcut (`day.ts`); visible tab only |
| Assign routes and housekeeping tasks to staff | Griptonite | Built | `TasksScreen.tsx`, `tasks.ts`: kinds strip, wash, inspect, other; assignee, wall, due day |
| "Last chance to climb" messages before a strip | Griptonite | Not built | No code (searched `apps/web/src/setter`, `apps/worker/src/setter`). Climber side untouched, as the spec's non-goals say |
| Planner timeline of resets | OnSet Staff | Partly | Month calendar only (`calendar.ts monthGrid`); no timeline, no forward projection |
| Publish planned climbs when the set is done | OnSet Staff | Built | `publish.ts publishSet`, "Publish all" / "Publish the N finished" (`WallScreen.tsx`) |
| Grade spread charts | OnSet Staff | Built | `SpreadChart.tsx` on Plan, Board, Reports |
| Assignments for setting, stripping, washing, inspections in one list | OnSet Staff | Built | `TasksScreen.tsx` (`TASK_KINDS` in `api.ts:188`); not linked to the due list, no recurrence |
| Push notifications | OnSet Staff | Not built | No push or notification code in the setter app; the repo's native push (migration 0032) is climber side only |
| Setting schedule weeks ahead | Pebble | Partly | Calendar by month, planned sets show on their date; weeks ahead only for sets someone already planned |
| Unavailable days on the schedule | Pebble | Built | `setter_days_off`, `OffToggle` in `CalendarScreen.tsx`, conflict line "X is off but holds N slots". Claiming a stretch does not check it |
| Comments on the schedule | Pebble | Not built | Tasks have a title only; sets have a notes field (`WallScreen.tsx`) but calendar days have none |
| Plan when and where climbs are set; assign setters | TopLogger | Partly | Plan a day plus claims; assign-by-head-setter not possible |
| Task assignments, staff tracking, exports | Vertical-Life | Partly | Tasks and Setters report exist; no export of any report |
| Printables | none in the research table (spec non-goal: printed climb cards) | Not built | No print styles or print route in `apps/web/src/setter` |
| Per-setter hand and clash checks | nobody (research "what stands out") | Built | `setterChecks.ts`, 8 kinds, tests in `setterChecks.test.ts` |
| Turnover quota | nobody named; owner's request | Not built | See owner's words |

## Things a setter would trip on

1. **Words the crew doesn't use.** The app says stretch, slot, pool, hand; the crew says zone, climb, "what's left", "my four". "Zone" in Plastic is a wall ("Zone 21", `wallNames.ts`), so the crew's word means two things already. The GymScreen field "Stretch size" has help text "Climbs reset in one go, 1 to 12." (`GymScreen.tsx` SettingsSheet), which explains nothing.
2. **Same thing, several names.** Planning a wall: "Plan a day" (`PlanScreen.tsx`) vs "Reset" vs "Fill-in" (`WallScreen.tsx`, `ResetScreen.tsx`); Reset blocks when a pending set exists. The day: "What's due" Today card, "Today's board" (sidebar) and "Board" (page title, `BoardScreen.tsx:title`), "Assignment". A not-yet-live set is "Pending" on the wall screen, "planned" on the plan screen. The stage 1 screenshot calls the wall "Zone 21", the stage 3 ones "Geo 21" for what looks like the same wall (older screenshot; the code now uses one function, `wallLabel`).
3. **No way to the other screens from the board on a phone.** Board, Wall, Climb and Reset screens swap the menu button for a back arrow (`SetterShell.tsx`). Not a dead end, but Tasks from the board is three taps.
4. **The board is a dead end for publishing.** No publish button, no link from a wall title to the wall screen (`WallBoard.tsx` section headings are plain text).
5. **Numbers without units.** "pool 5 left" (`BoardScreen.tsx`), Hands "2·3·6" (`Hands.tsx gradesOf`) with no V and no colours, the header chart with unlabeled bars (stage3 `board-phone.png`), "Nothing up / 0 climbs". Target weights are "whole-number weights" with no sentence on what they mean.
6. **Admin-only things a working setter would need to see.** Colours and Targets screens show "Only admins can change..." with nothing readable (`ColorsScreen.tsx:187`, `TargetsScreen.tsx:146`), so a setter cannot see which pairs clash or why a colour counts as warm. Edit rotation is admin only. Release of another setter's stretch is admin only (right for safety, but the crew has no "ask head setter" path in the app).
7. **Colour as the only label on the board.** `SlotChip` shows a dot and a grade. A colour-blind setter, the very person the warnings are for, can read the colour name only inside the pool sheet or the warning text.
8. **Warnings stop meaning anything when there are many.** The pool sheet marks every row when the neighbour is red (stage3 `04-b-pool-sheet-warns.png`: "14 warnings" in the header, every row "!"). Only the first warning per row is shown.
9. **A taken slot looks like a free slot for up to 4 seconds**, and the take then fails with "Someone took that a moment ago" (`BoardScreen.tsx run()`). Handled, but a setter in the hold room on bad wifi has no offline hint beyond "That didn't go through. Try again."
10. **Done without a spot.** Status Complete does not need a pin (`entry.ts doneEdit`), and the "Today" card counts it as set (`due.ts settingDay`, `status >= 5`). The climb then goes onto the climber map at an evenly spread position (`publish.ts spread`). The wall screen warns "N without a spot yet" but only once the wall is open.
11. **Date logic on the phone.** Plan and sidebar use the phone's `new Date()` for today (`PlanScreen.tsx today()`, `SetterShell.tsx`); the server uses the gym's timezone. Fine at the gym, wrong for a head setter planning from elsewhere.
12. **Most common action count.** Taking a slot is 3 taps (good). Finishing a climb is 5 or more (see step 7). Publishing from the board is 5 screens.

## Gap list for a next round

**Must**
- Send a push or at least a visible on-screen badge to the setters named in a neighbour or hand warning, and keep the board refreshing in the background where the browser allows it.
- Add a head-setter "assign stretch to a person" action to the board and the plan (admin picks the setter; the claim stays race-safe).
- Block or confirm publishing a wall while another setter still holds unfinished slots; name the holders (`publish.ts`, `sets.ts`).
- Add a turnover quota: store a target (walls or climbs reset per period) per gym, show progress on What's due and in Reports. Needs the owner's definition first.
- Put a publish button and a link to the wall screen on each wall on the board, and put the menu back on the board (or add a bottom bar) so Tasks and Calendar are one tap away.

**Should**
- Make `bad-remainder` catch the owner's example: V0,V1,V2,V3 left for the last stretch (raise `remainderMinSpan` to 4 or compare to stretch size, `setterChecks.ts`).
- Predict `style-cluster` on the style chip: pass the chosen tag into `wouldWarn` (`board.ts`) so the warning shows before the tap lands.
- Show colour names (short) on board chips and Hands (add the V and the colour), and add V labels or a unit line under the header chart.
- Let setters read Colours (families, clash pairs) and Targets; keep edit admin only.
- Project rotation due dates onto the calendar (next due date per wall) and create strip tasks when a day is saved.
- Fix "Stretch size" wording; use one name for the day's board and one for planning; name stretches by where they sit ("Geo 21, left end").
- Make claim warn when the setter is marked off that day (`claims.ts`, `setter_days_off`).
- Cut finishing to 3 taps from the board: tapping your own chip should open the entry sheet, with move, release and style under it.
- Treat an unplaced "Done" as unfinished, or ask for the spot before publish.

**Later**
- A real style distribution chart per grade and per wall in Reports.
- "Last chance to climb" messages before a strip (climber side).
- Printable wall and day sheets; export of reports.
- Comments on calendar days; a timeline view of resets.
- Recurring tasks (weekly wash, monthly inspection).
- A wall-type grouping for rotation (top-out, speed, training) and a sort by age.
- Check warm/cold alternation across a whole hand, and non-neighbour clashes at distance two.
- Socket-based board (spec approach 2) if 4-second polling proves too slow.


---

# Closed since this audit was written

The counts and Must lists above describe the code before the fix pass. These items from them are now built (see `docs/overnight/2026-12-06-setter-round2-decisions.md`):

- A head setter can assign an open stretch to a named setter (board, admin only).
- The count grid, the plan and Targets go up to the gym's top grade (V12 at Silver Street); nothing folds into V10.
- A set can be renamed and, while planned, re-dated. A planned set is deleted by dropping its wall from the plan. Deleting a set that is already up is still not built.
- A colour can be retired when no planned or current climb uses it.
- The gym's default rotation can be changed (Targets).
- The wall list has "Hide finished" and a one-tap status change; the wall screen refreshes itself every 10 seconds.
- Publishing while another setter still holds unfinished climbs is refused for setters and names the holders; "Publish the finished" with nothing finished is refused.
- The board has the menu on a phone, a link from each wall to its wall screen and publish, and boards for other dates are reachable from What's due, the wall screen and the calendar.
- The "what's left" warning fires for V0 to V3; a style-cluster warning shows on the style chip before the tap; black is exempt from same-colour neighbour and hand-colour warnings.
- Chips, reports and wall rows name the colour; the header chart has grade labels.
- Any setter can read Colours and Targets; editing stays with head setters.
- The calendar shows when each wall comes due from its rotation.

Still open from the Must lists: a push or other notice to setters when the board isn't open; a turnover quota (needs the owner's definition); wall create, rename, reorder and delete and a gym settings screen for name, timezone and address; live refresh on the full climb editor.
