# Setter round 3, track A: gym admin (task plan)

2026-12-07. Built from "Track A: gym admin" in `2026-12-07-setter-round3.md`, on the branch this session was given (`claude/setter-r3-admin-3a2db5`, from `claude/setter-r2-done` a7485cb). Local commits only.

## Steps

1. **Migration 0043** (`apps/worker/migrations/0043_setter_admin.sql`): `setter_walls.label`, `setter_walls.retired_at`, `setter_gyms.address`, `setter_sets.deleted_at`, and a one-column guard table `setter_guard (n CHECK n = 0)` that lets a batch abort itself (used by bulk edit, so it is all or nothing).
2. **Shared schemas** in `packages/shared/src/setterAdmin.ts`, exported from `index.ts` with one line.
3. **Worker routes** in `apps/worker/src/setter/admin.ts`, mounted with one line in `routes.ts`. Every route is admin only (403 `admin_only` for a setter), except `GET /gyms/:slug/wall-labels`, which every staff member needs to show wall names:
   - walls: list, rename (label), reorder, retire, restore, delete (no sets ever), create from a tapped line;
   - gym settings: read and save name, timezone, address, default rotation;
   - delete a set (current, past or pending) with a typed confirm;
   - change a person's role; the last admin can't be demoted.
4. **Bulk edit** `POST /climbs/edit-many`, appended to `climbs.ts`.
5. **Web**: `apiAdmin.ts` (queries, calls, the wall-name helper `api.ts` re-exports), `admin/WallsAdminScreen.tsx`, `admin/NewWallScreen.tsx` with `admin/GymDrawing.tsx`, `admin/GymSettingsScreen.tsx`, `admin/WallHeaderActions.tsx` (Add one climb, Delete this plan, Delete this set), `admin/WallSelectionActions.tsx` and `admin/BulkEditSheet.tsx`, the role control in `UsersScreen.tsx`, menu entries "Walls" and "Gym settings", three routes.
6. **Tests**: `apps/worker/test/setter-admin-*.test.ts` (each route, role checks, cross-gym ids, never deletes a `climbs` row), web helper tests, the seams test lines for the two admin slots.
7. **Browser check** at 390 px, desktop and dark; screenshots in `docs/screenshots/setter-r3/admin/`.

## Decisions

- **A created wall's line.** Walls in the snapshots are closed outlines (out along one face, back along the other), which `spread()` and `buildIsoWall` expect. A tapped line is the wall's face; the worker turns it into an outline 6 plan units thick (the face, then the same points offset back), builds `iso_geometry_json` with `buildIsoWall(outline, [], { height: 40 })` as the seed does, puts the label at the line's middle, `display_order` after the last wall, and gives it a region: the region of an existing wall within the gym's region threshold, or a new one-wall region. `source_id` stays null.
- **Retire** refuses a wall with a planned set (delete the plan first), so no claimed slot is dropped by a retire. With a set up, the confirm sends the climb count the admin saw; a different count on the server is 409 `count_changed`. Climbs come off the map (`climbs.removed_at`, setter climbs `stripped_at`), the live set ends and is banked through `endSetAndBank`, the setter set becomes past.
- **Delete a set** needs the word `delete` typed. A current set is taken down as retire does, then marked `deleted_at`. A past set is only marked. A planned set is removed the way dropping it from the plan removes it, with the same refusal when someone holds a slot.
- **Role change** has the last-admin check inside the UPDATE, so two admins demoting each other at once can't leave the gym without one.

## Gap in the round 3 plan (asked of the round 2 session)

The board, Plan, the board's Hands list and task lines print the wall name the worker sends; they never call `wallLabel`. Retired walls can only leave What's due, Plan, Calendar and Targets in the worker reads. Those reads (`gym.ts`, `due.ts`, `day.ts`, `targets.ts`, `tasks.ts`, `assignment.ts`, `wall.ts`, `reports.ts`) are not in track A's file list, and three are track R's. The question went to the round 2 session; the answer and what was done are recorded in the report at the end of this file.

## Report

Branch `claude/setter-r3-admin-3a2db5`, from `claude/setter-r2-done` (a7485cb). Commits: 8c8539b (worker routes, migration 0043, shared schemas, 29 worker tests), 535a872 (web screens, slots, nav, routes, 10 web tests), and 36d56d7 (copy fixes, screenshots, this report) and the commit after it (setter pass, retaken delete sheet, typecheck fix).

**Tests.** Run on 2026-12-07 after the last change: `npm test` passes in every workspace (worker 1367, web 977, and the other three 222, 45 and 142). `npm run typecheck` is clean in every workspace once a cast in `setter-admin-walls.test.ts` was fixed. Track A adds `setter-admin-walls.test.ts` (16) and `setter-admin-sets.test.ts` (13), covering each route, every refusal, the last-admin race guard and the all-or-none bulk edit, plus `admin.test.tsx` (10), covering both wall-screen slots and the helpers.

**Checked in the browser** (local worker on a copy of the D1 data with 0043 applied locally, signed in as an admin; screenshots in `docs/screenshots/setter-r3/admin/`):
- Walls list at 390 px: reorder, rename Comp Wall 15 to Comp Wall East (the climber map still says Zone 15), retire Comp Wall 16 with 11 climbs (the climber map shows it stripped), bring it back.
- New wall: three taps land where tapped, the wall appears at once, renders in 3D and joins a touching wall's region.
- On that wall: planned 3 climbs, bulk-edited 2 to Complete, published; the climber map API showed 3 climbs. Deleted the set with the typed word: the wall is stripped, all 3 `climbs` rows kept with `removed_at`.
- Gym settings: the timezone warning shows on change; the address saves and survives a reload.
- Users: role select per person; demoting the only admin shows "The gym needs at least one admin".
- As a setter, from curl: every admin route answers 403 `admin_only`; `/wall-labels` answers 200.
- As a setter, in the browser at 390 px: the menu has no Users, Walls or Gym settings. `/walls`, `/walls/new`, `/settings` and `/users` by direct URL show the "Only admins…" note. A wall screen shows Add one climb and no Delete.
- The delete-set sheet: the button stays disabled until "delete" is typed (cancelled, nothing deleted).
- Desktop width (new-wall screen with the side nav) and dark mode (gym settings, new wall).
- Console: only 401s before sign-in and the deliberate 409 from the last-admin test.

**Not checked.** A gym still run in Plastic in the browser (worker tests cover the 409). Remote D1: migration 0043 is not applied there.

**Gap answer.** No reply came from the round 2 session, so track A stayed inside its files. Not met, and waiting on the owner or the round 2 session:
- Labels show only in the walls admin list, the new-wall drawing and `/wall-labels`. The board, Plan, Hands and task lines still print the usual name.
- Retired walls still appear in What's due, Plan, Calendar and Targets.
- Deleted sets still appear in the wall's past list and in reports.
- The climber map lists every wall, so a new wall shows as stripped before its first publish and a retired wall stays on the map (game code).
- Gym settings has no link to Targets for per-wall rotation; that needs `TargetsScreen`, track R's file.
- In the local browser pane, the signed-in session dropped four times, each 10 to 60 seconds after sign-in. Each time `/me` turned 401 after plain GETs, with no admin request before it, while the session row was still valid on the server. That points to the pane no longer sending the cookie (set `secure`, through the Vite proxy); track A's code isn't involved, but nobody has found the cause.
- The older `POST /staff` upsert can still change a role without the last-admin check.
