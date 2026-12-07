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

(filled in when the track is done)
