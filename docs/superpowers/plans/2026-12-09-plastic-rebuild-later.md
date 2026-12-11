# Plastic rebuild: the "Later" row, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the items in the rebuild map's "Later" row that a gym's own staff use: the gym info menu, contacts, automated reports (with email sending off), and editing the line of a wall added in VEKT (which also covers moving and turning it, VEKT's map editor).

**Architecture:** Each item follows the climber-view pattern: a zod schema in `packages/shared`, a Hono route file under `apps/worker/src/setter/`, a hook in `apps/web/src/setter/api*.ts`, and an admin screen linked from Settings (`ManageScreen.tsx`). Automated reports reuse `settersReport()` from `reports.ts` to build a past period's report as HTML and keep every run. The wall line editor reuses `GymDrawing` and the outline and geometry code `createWall` already uses.

**Tech Stack:** React 19, TanStack Router and Query, Tailwind, Hono on Cloudflare Workers with D1, zod, vitest (no DOM: `renderToStaticMarkup`).

**Spec:** `docs/superpowers/specs/2026-12-09-plastic-rebuild-map.md` (§5.6 Map, walls and dots; §5.8 KAYA settings, Automated reports, News posts and Contacts; §8 "Later" row).

## Global Constraints

- Plastic is read-only. Never write to it. No push, merge, deploy or remote migration without the owner's yes.
- Only touch `apps/web/src/setter/`, setter worker routes (`apps/worker/src/setter/`, registered in `apps/worker/src/setter/routes.ts`; `apps/worker/src/index.ts` only for Task 3's tick call), shared setter types (`packages/shared/src/setter*.ts`), new migrations, `docs/STATUS.md` and the spec. No climber screens.
- No paid services. Email sending stays off. Do not add an email provider, an SDK or a new binding. Do not add a cron trigger: use the existing `*/10 * * * *` tick in `apps/worker/src/index.ts`.
- Migrations: Task 1 uses `0058_setter_gym_menu.sql` and Task 2 uses `0059_setter_contacts_reports.sql`. Each needs a STATUS note: "apply remotely before deploying the worker".
- Every admin write route checks `requireStaff(c, gym.id, 'admin')`. Reads are admin-only for contacts and reports, because they hold personal data. The gym menu read is staff.
- Copy: plain and specific, with no "due" or "overdue" wording. Use the curly apostrophe (’) in UI strings, as the setter screens already do.
- Tests run with `npx vitest run --root apps/web --maxWorkers=2` and `npx vitest run --root apps/worker --maxWorkers=2`, plus `npm run typecheck`. Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --`.
- Never start a dev server from a subagent. The controller does the browser checks.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A gym with no saved menu, contacts or report configs: every read returns empty lists, and every screen shows an empty state, not an error. (Tasks 1–3)
- The same contact email entered twice, in any letter case: the second save is refused with 409 `email_taken`, and the screen says so. (Task 2)
- An automated report for a period with no climbs set: it still produces a run that says "No climbs were set", and the tick doesn't create it again. (Task 3)
- A run is made once per config and period, even if the tick and "Make it now" race: a unique index on `(config_id, period_start)` keeps one, and the losing insert is ignored. (Task 3)
- Reshaping a wall that has placed climbs: each pin keeps its place along the wall, at the same share of the length and the same distance off the line. The dots don't vanish or pile up at one end. (Task 4)

---

### Task 1: Gym info menu (KAYA's gym menu), admin editor

Branch `claude/setter-gym-menu`, cut from `claude/setter-climb-feedback`.

**Files:**
- Create: `apps/worker/migrations/0058_setter_gym_menu.sql`. It adds `gym_menu_json TEXT` to `setter_gyms`.
- Create: `apps/worker/src/setter/gymMenu.ts`, registered in `apps/worker/src/setter/routes.ts` like the other setter route files.
- Modify: `packages/shared/src/setterData.ts`
- Create: `apps/web/src/setter/data/GymMenuScreen.tsx`. Modify `routes.tsx`, `ManageScreen.tsx` and `apiData.ts`.
- Test: `apps/worker/test/setter-gym-menu.test.ts` (copy the setup of `setter-data-climber-view.test.ts`), `apps/web/src/setter/data/gymMenu.test.tsx`

**Interfaces:**
- Produces, in shared:
  - `GymMenuItemSchema` = `{ id: string, kind: 'hours'|'waiver'|'classes'|'membership'|'custom', title: string (trimmed, 1–40), body }`. The body is one of:
    - `{ type: 'link', url: string }`, where the url is `https://` only
    - `{ type: 'text', text: string }`, 1–2000 characters
    - `{ type: 'submenu', items: { title, body: link|text }[] }`, 1–10 entries, one level deep
  - `GymMenuSchema` = `{ items: GymMenuItem[] }`, at most 10 items
  - `MENU_KINDS`, with the default titles `Hours & Info`, `Waiver`, `Classes`, `Membership`, `Custom`
- Routes:
  - `GET /api/setter/gyms/:slug/gym-menu`, for staff. It returns `{ items: [] }` when nothing is saved.
  - `PUT` on the same path, for admins. The body is a `GymMenu`, and the route returns the saved menu.
- Web: `useGymMenu(slug)`, `saveGymMenu(slug, menu)`, and `DATA_KEYS.gymMenu(slug)`.

- [ ] Worker test: GET with nothing saved gives `{ items: [] }`. An admin's PUT round-trips. A setter's PUT gets 403. An `http://` link, an 11th item and a submenu inside a submenu each get 400.
- [ ] Implement the migration, schema and routes. Run the worker tests: pass.
- [ ] Web test: the screen with no items shows "No menu items yet." and an "Add an item" button. With one link item, it shows the item's title and the url. The note "Climbers don’t see this menu in VEKT yet." is always shown.
- [ ] Implement `GymMenuScreen`. It is admin-only: setters see "Only admins can change the gym menu." It shows the item list with Up and Down buttons (reuse `moved()` from `apiAdmin.ts`) and a Remove button. "Add an item" offers the five kinds. Each item has a title field and a Link / Text / Submenu picker with that type's fields. A Save button saves the whole list. Add the "Gym info menu" row (admin) under Gym in `ManageScreen` and the route `/setter/$gym/gym-menu`.
- [ ] Run typecheck and both suites. Add a STATUS "In progress" row (branch, migration 0058). Commit.

### Task 2: Contacts

Branch `claude/setter-auto-reports`, cut from `claude/setter-gym-menu`.

**Files:**
- Create: `apps/worker/migrations/0059_setter_contacts_reports.sql`. It holds all three tables for Tasks 2 and 3:
  - `setter_contacts` (id, gym_id, first_name, last_name, email, role, created_at), with a unique index on `(gym_id, lower(email))`
  - `setter_report_configs` (id, gym_id, name, period CHECK in ('month','quarter'), created_at)
  - `setter_report_config_contacts` (config_id, contact_id, PRIMARY KEY both)
  - `setter_report_runs` (id, config_id, gym_id, period_start, period_end, html, created_at, sent_at NULL, send_note), with a unique index on `(config_id, period_start)`
- Create: `apps/worker/src/setter/contacts.ts` (registered in `setter/routes.ts`), `packages/shared/src/setterReports.ts`, `apps/web/src/setter/data/ContactsScreen.tsx`. Modify `apiData.ts`, `routes.tsx` and `ManageScreen.tsx`.
- Test: `apps/worker/test/setter-contacts.test.ts`, `apps/web/src/setter/data/contacts.test.tsx`

**Interfaces:**
- Produces:
  - `ContactSchema` = `{ id, firstName (1–40), lastName (0–40), email (zod email, stored lower-case), role (0–40) }`
  - `NewContactSchema` = the same without `id`
- Routes, all admin-only:
  - `GET /gyms/:slug/contacts` returns `{ contacts }`, sorted by first name
  - `POST` adds a contact. A duplicate email gets 409 `email_taken`, in any case.
  - `PUT /contacts/:id` and `DELETE /contacts/:id`
  - Delete is a hard delete (it is personal data). It also deletes the contact's `setter_report_config_contacts` rows in the same batch.
- Web: `useContacts`, `addContact`, `saveContact`, `removeContact`

- [ ] Worker tests:
  - Add, list, edit and delete work.
  - `Sam@x.com` after `sam@x.com` gets 409.
  - A setter gets 403 on GET.
  - A contact on a report config is removed from it on delete.
- [ ] Implement the migration, schema and routes. Run the tests: pass.
- [ ] Web test: the empty state says "No contacts yet. Contacts get the gym’s automated reports." On a 409, the form says "That email is already a contact."
- [ ] Implement the screen at `/setter/$gym/contacts`: a list, an add form, and edit and remove on each contact. Remove asks to confirm in one line. Add the "Contacts" row (admin) under Gym in Manage.
- [ ] Run the suites. Add a STATUS row for this branch (migration 0059). Commit.

### Task 3: Automated reports, sending off

Same branch as Task 2.

**Files:**
- Create: `apps/worker/src/setter/autoReports.ts`, which holds the routes, `buildRunHtml`, `periodBefore` and `makeDueRuns`. Modify `apps/worker/src/index.ts` so the `*/10` tick calls `makeDueRuns(env, scheduledTime)` inside its own try/catch.
- Modify: `packages/shared/src/setterReports.ts`
- Create: `apps/web/src/setter/data/AutoReportsScreen.tsx`. Modify `apiData.ts`, `routes.tsx` and `ManageScreen.tsx`.
- Test: `apps/worker/test/setter-auto-reports.test.ts`, `apps/web/src/setter/data/autoReports.test.tsx`

**Interfaces:**
- Consumes: `settersReport(db, gym, from, to)` from `reports.ts`, and the contacts tables from Task 2.
- Produces:
  - `periodBefore(today: string, period: 'month'|'quarter'): { from: string; to: string }`. It returns the last complete calendar month or quarter before `today` (YYYY-MM-DD, in the gym's local time). Quarters start in Jan, Apr, Jul and Oct.
  - `buildRunHtml(gymName, from, to, report: SetterReportSettersPlus): string`. It is a self-contained HTML page with inline styles and every name escaped. It shows:
    - the gym name and the date range
    - climbs set, walls set, and setters
    - the most-set grade and colour (when the report has them)
    - a per-setter table: name, climbs, gems, set days
    - "No climbs were set in this period." when the total is 0
  - `makeDueRuns(env, now)`: for each config whose `periodBefore` has no run, it inserts one, with `INSERT OR IGNORE` on the unique index. Sending goes through `sendRun(env, run)`. While `env.REPORT_EMAIL !== 'on'`, `sendRun` leaves `sent_at` NULL and sets `send_note` to `email_off`. With the switch on it still does nothing but set `send_note` to `no_sender`, because no provider is wired. `REPORT_EMAIL` is an optional string on `Env`, and it is not added to wrangler config.
- Routes, all admin-only:
  - `GET /gyms/:slug/auto-reports` returns `{ configs: [{ id, name, period, contactIds, runs: [{ id, from, to, createdAt, sent: boolean, sendNote }] }] }`
  - `POST` takes `{ name, period, contactIds }`
  - `PUT /auto-reports/:id` and `DELETE /auto-reports/:id` (the delete also removes that config's runs)
  - `POST /auto-reports/:id/run` makes or returns the run for the last full period
  - `GET /auto-report-runs/:id` returns `{ html }`
  - Every `contactIds` entry must belong to the same gym, or the request gets 400 `bad_contact`.

- [ ] Worker tests:
  - `periodBefore('2026-12-09','month')` gives `{from:'2026-11-01',to:'2026-11-30'}`. `periodBefore('2026-12-09','quarter')` gives `{from:'2026-07-01',to:'2026-09-30'}`. `periodBefore('2026-01-15','quarter')` gives `{from:'2025-10-01',to:'2025-12-31'}`.
  - `buildRunHtml` escapes `<b>` in a setter name. A total of 0 gives the "No climbs were set" line.
  - `makeDueRuns` run twice makes one run per config.
  - With `REPORT_EMAIL` unset, the run's `sendNote` is `email_off`.
  - A contact from another gym gets 400.
  - A setter gets 403.
- [ ] Implement it. Run the tests: pass.
- [ ] Web tests:
  - The screen always shows this banner: "Email sending is off. Reports are made and kept here, but nobody is emailed yet."
  - A config row reads "Monthly · 2 contacts".
  - A run reads its range, as "Nov 1 – Nov 30, 2026", plus "Not emailed".
- [ ] Implement the screen at `/setter/$gym/auto-reports` (the "Automated reports" row, admin, under Printouts and data):
  - It lists the configs.
  - Add and edit cover the name, Monthly or Quarterly, and which contacts get it.
  - When there are no contacts, the screen says "Add contacts first" and links to `/contacts`.
  - "Make it now" sits on each config.
  - Each config has a list of past runs. Opening one shows the HTML in `<iframe sandbox="" srcDoc=…>` at full width.
- [ ] Run the suites. Update the spec's Automated reports and Contacts rows to Part (sending off). Commit.

### Task 4: Wall line editor (move, turn, redraw), walls added in VEKT only

Branch `claude/setter-wall-line`, cut from `claude/setter-auto-reports`.

**Files:**
- Modify: `apps/worker/src/setter/admin.ts`. Add `PUT /walls/:id/line`, and pull the geometry build out of `createWall` into `wallGeometry(face: Pt[])`, returning `{ outline, iso, labelAt }`, so both routes use it.
- Create: `packages/shared/src/setterWallLine.ts`, holding the pure helpers `carryPin`, `moveLine` and `turnLine`.
- Create: `apps/web/src/setter/admin/WallLineScreen.tsx`. Modify `routes.tsx`, `apiAdmin.ts`, and the wall row in `WallsAdminScreen.tsx` (an "Edit line" action on walls added in VEKT).
- Test: `packages/shared/src/setterWallLine.test.ts`, `apps/worker/test/setter-wall-line.test.ts`, `apps/web/src/setter/admin/wallLine.test.tsx`

**Interfaces:**
- Produces:
  - `carryPin(oldFace: Pt[], newFace: Pt[], pin: Pt): Pt`. It takes the pin's share along `oldFace` (from the nearest point on the line) and its signed distance from the line, then puts it at the same share and the same signed distance on `newFace`. Round to 0.1.
  - `moveLine(face, dx, dy)` and `turnLine(face, degrees)`, which turns about the line's midpoint by `midpoint()`.
  - `AdminWall` gains `editable: boolean`, which is true when `source_id IS NULL`.
- Route `PUT /walls/:id/line` takes `{ line: Pt[] }`. It checks:
  - admin plus `requireVektRun`
  - the wall's `source_id` is NULL, or the request gets 409 `seeded_wall`
  - `cleanLine`, or the request gets 400 `line_too_short`

  It then writes `polyline_json`, `iso_geometry_json` and `label_at_json`, and moves every non-deleted climb's `pin_x`/`pin_y` on that wall's current set with `carryPin`, all in one batch. Region membership is left as it is.

- [ ] Shared tests for `carryPin`:
  - A pin at the middle of a 2-point line stays at the middle of the moved line.
  - A pin 1 unit left of the line stays 1 unit left after a 90° turn.
  - A pin past the end is clamped to the end.
  - A line turned by 90 and then −90 comes back within 0.1.
- [ ] Worker tests:
  - Editing a seeded wall gets 409.
  - The line is saved and `label_at` is recomputed.
  - Pins are moved.
  - A setter gets 403.
- [ ] Implement it. Run the tests: pass.
- [ ] Web test: the screen shows the "Move", "Turn" and "Redraw" modes. Saving with fewer than 2 points is disabled.
- [ ] Implement `WallLineScreen` at `/setter/$gym/walls/$wall/line`. It shows `GymDrawing` with the other walls as a backdrop. The modes are:
  - **Move**: arrow buttons nudge by 1 frame unit, and a shift toggle nudges by 10.
  - **Turn**: ±15° and ±90° buttons.
  - **Redraw**: clear the line, then tap new points, as on New wall.

  Save, then go back to Walls. Seeded walls show "This wall’s shape comes from the gym map. Ask VEKT to change it." instead of the editor.
- [ ] Run the suites. Add a STATUS row. Update the spec rows for wall drawing and the map editor to Part. Commit.

## Not in this plan (rulings)

- **News posts:** the spec puts them out of scope for setting, and showing them is climber-facing. Parked.
- **Showing the gym menu to climbers:** that is a climber screen, out of bounds. The editor says so. This is a follow-up.
- **Sector photos in the map editor:** they need image storage (R2 is off).
- **Editing seeded walls' shapes:** their geometry is the owner's gym map (parts and zones). Plastic also keeps shape editing with its own staff.
