# Setter round 2, stage 6: calendar, days off, tasks — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The crew sees a month of planned resets, who is off, and one list of jobs (strip, wash, inspect, other) that anyone can tick off.

**Architecture:** Two new tables, one worker module (`tasks.ts`) and three small screens. The calendar is a read that joins set dates, days off and tasks due.

**Tech Stack:** as stage 1.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Goal 8; Data rows for stage 6; tasks / days-off / calendar routes; Screens "Calendar", "Tasks").

## Global Constraints

- Local only: no deploy, no push, no remote migration.
- Migration: `apps/worker/migrations/0040_setter_tasks.sql` (next free number if taken; say so) with `setter_tasks` and `setter_days_off` exactly as the spec's Data table lists their columns; `setter_days_off` primary key (`staff_id`, `day`).
- Task kinds: `strip`, `wash`, `inspect`, `other`, shown as "Strip", "Wash holds", "Inspect", "Other".
- Any staff member can add, assign, edit and tick off any task, and set their own days off; admins set anyone's days off. Nobody deletes a done task; an open task can be deleted by its creator or an admin.
- Days are `YYYY-MM-DD` in the gym's zone.
- The calendar is a read; planning a day still happens on the Plan screen (a calendar day links to it).
- Plain copy; VEKT look; 390 px and desktop, light and dark; screenshots under `docs/screenshots/setter-r2/stage6/`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. A task with no due day and no wall is valid and lists under "No date".
2. Ticking a task twice (two phones) leaves one `done_at` and the first ticker's name.
3. A day off on a day the setter already holds slots is allowed and shows on the board's day in the calendar as a conflict line ("Jared is off but holds 4 slots").
4. Overdue open tasks (due before today) sort first and say how many days late.
5. A month with no sets, tasks or days off renders an empty calendar, not an error.

---

### Task 1: Tasks and days off in the worker

**Files:** Create the migration, `apps/worker/src/setter/tasks.ts`, `apps/worker/test/setter-tasks.test.ts`; Modify `packages/shared/src/setter.ts`, `apps/worker/src/setter/routes.ts`

**Interfaces — Produces:** `TaskKindSchema`, `SetterTaskSchema = { id, kind, title, wallId: string|null, wallName: string|null, dueDay: string|null, assignee: string|null (staff id), doneAt: number|null, doneBy: string|null (staff id), createdBy: string }`, `TaskBodySchema = { kind, title: 1–80 chars, wallId?: nullable, dueDay?: nullable, assignee?: nullable }`; routes: `GET /gyms/:slug/tasks?open=1` → `{ tasks, names }`; `POST /gyms/:slug/tasks`; `PUT /tasks/:id` (body as create); `POST /tasks/:id/done` and `/undone` (done is `UPDATE ... WHERE done_at IS NULL`); `DELETE /tasks/:id`; `GET /gyms/:slug/days-off?from=&to=` → `{ staffId, day }[]`; `PUT /gyms/:slug/days-off` body `{ staffId, day, off: boolean }`; `GET /gyms/:slug/calendar?from=&to=` → `{ days: { day, sets: { wallId, wallName, status, slots, taken }[], off: string[] (staff ids), tasks: number, conflicts: string[] }[], names }` listing only days that have something.

- [ ] **Step 1: Failing tests** for each route and each Review Focus item 1–4 (5 is the web task's), plus permissions (setter can't set another's day off; non-staff 403; assignee must be this gym's staff, wall must be this gym's).
- [ ] **Step 2–4:** fail, implement, tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): tasks, days off and the calendar read`.

### Task 2: Tasks and Calendar screens

**Files:** Create `apps/web/src/setter/TasksScreen.tsx`, `CalendarScreen.tsx`, `calendar.ts` (+ test); Modify `routes.tsx` (`/setter/$gym/tasks`, `/setter/$gym/calendar?month=YYYY-MM`), `SetterShell.tsx` (menu "Tasks", "Calendar"), `GymScreen.tsx` (under the Today card: "{n} open tasks, {m} overdue" linking to Tasks), `api.ts`

**Interfaces — Produces:** `monthGrid(month: string): string[][]` (weeks of `YYYY-MM-DD`, Monday first, padded with neighbouring days) and `taskOrder(tasks, today)` (overdue first by lateness, then by due day, then "No date"; done last) in `calendar.ts`.

Tasks screen: filter chips (All, Mine, each kind), an "Add a task" row (kind, title, wall, due day, who), the list with a tick box per task, "3 days late" in the over tone, the assignee's name; done tasks collapse under "Done". Calendar: a month grid; each day cell shows a dot per wall being set (count), a small mark when anyone is off, a number for tasks due; tapping a day opens a panel below with its sets (link to the board or "Plan this day"), who is off (toggle "I'm off this day"; admins can toggle anyone from a list), conflicts, and the day's tasks. On a phone the grid stays seven columns with compact cells.

- [ ] **Step 1: Failing tests** for `monthGrid` (December 2026 starts on a Tuesday: first row begins 2026-11-30) and `taskOrder`.
- [ ] **Step 2–3:** implement; web tests + typecheck pass.
- [ ] **Step 4: Browser check** (stack: `.superpowers/sdd/local-stack.md`): add three tasks (one overdue, one undated), tick one, see order; mark a day off, see it on the calendar and the conflict line when that setter holds slots; open an empty month (Focus 5); 390 px and desktop, light and dark, console clean, screenshots saved.
- [ ] **Step 5: Commit** `feat(setter): tasks and calendar screens`.
