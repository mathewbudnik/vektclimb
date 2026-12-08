# Setter app, round 1: a local rebuild of Plastic's setting core

2026-12-06. Approved by the owner in conversation ("Yes, build round 1"). Background: `2026-12-06-plastic-audit.md` (what Plastic does) and `2026-12-06-plastic-map.md` (Plastic screen by screen; round 1 is its §5 item 1).

## Why

Momentum pays for Plastic, and its setters find it slow and glitchy, especially on a phone. The owner wants VEKT to own the setter side. They asked for a working **local** copy of Plastic first, under VEKT's name and look and close to Plastic screen for screen. Then they'll pick it apart. Nothing in round 1 is deployed or seen by anyone outside.

## Goals

A setter, on a phone or a laptop, against a local VEKT with Silver Street's real walls and climbs, can:

1. Sign in with an emailed code. Only people a gym admin has added get in.
2. As an admin, add and remove setters by email, and manage the gym's colours.
3. Open the gym: its walls with set dates, climb counts and a staleness warning.
4. Open a wall: its drawing with a dot for each climb, and the climb list (colour, grade, setter, status, date), with sort and filter.
5. Edit a climb with Plastic's fields: colour, grade, setters, status, style tags, risk / intensity / complexity, notes, name, gem, benchmark, points, date set, and its spot on the wall, placed by tapping.
6. Reset a wall: a full reset or a fill-in, from a colour × grade count grid, either as a pending set or "Set wall now". Publish a pending set.
7. Strip selected climbs or strip by colour or tag. Delete a climb.
8. See the Assignment page: every set for a chosen date, across walls, with each climb's setter and status.
9. See a published set on the VEKT climber map in place of Plastic's for that gym.

## Non-goals (round 1)

- Plastic's tags pages, grade targets, placards and printing, Kaya-style settings, reports, setter cards, the map and wall editors, news, challenges, billing, outdoor pages. They come in later rounds (map doc §5).
- My fixes from the map doc's **Later** column: the one-board day, claims, the one-sheet entry. Round 1 is Plastic's layout.
- Routes (anchors, lead/TR). Silver Street is bouldering only; "strip by anchor" waits for Katy.
- Deploying, remote migrations, or switching any live gym off Plastic.

## What must not happen

- Two setters editing the same climb silently overwrite each other or lose a climb. That is Plastic's worst bug (owner). Every edit carries the version it was based on, and a stale edit is refused with "changed by someone else, reloaded". This is my call: it prevents data loss without changing Plastic's layout.
- Climber-side code changes behaviour. The climber map, game, sync and ledgers keep working as they do.
- Plastic is ever written to. Round 1 doesn't read Plastic either; it uses the data already in local D1.

## Approach

Three ways were considered:

1. **Setter area inside the VEKT web app, own tables, publish through VEKT's set lifecycle (chosen, the owner said yes).** The app lives at `/setter` in `apps/web` with its own shell. The worker gets a `setter` module and new tables. "Set wall now" calls the same `endSetAndBank` and `startNewSet` the Plastic sync calls, so the climber map, banking, new-set alerts and the game work unchanged.
2. **Add setter columns to `climbs` and a `pending` status to `sets`.** Fewer tables, but every climber query that reads `status != 'archived'` would need changing, and those files belong to other work.
3. **A separate Vite app (`apps/setter`).** Cleaner for a separate App Store listing later, but it would duplicate sign-in and the map code VEKT already has. The App Store choice can still be made later; the `/setter` routes can be packaged on their own then.

## Design

### Data (one new migration, `apps/worker/migrations/0035_setter.sql`)

| Table | Holds |
|---|---|
| `setter_gyms` | `gym_id` (PK), `run_by_vekt` (0/1), `adopted_at`, `stale_weeks` (default 8). A gym with `run_by_vekt = 1` is skipped by the Plastic sync. |
| `setter_staff` | `id`, `gym_id`, `email` (lower-case), `user_id` (filled on first sign-in), `name`, `role` (`admin` or `setter`), `added_by`, `added_at`, `removed_at`. Unique on (gym, email). |
| `setter_colors` | `id`, `gym_id`, `name`, `hex`, `hex2`, `grade_start`, `grade_end`, `sort`, `retired_at`. |
| `setter_sets` | `id`, `gym_id`, `wall_id`, `name`, `set_date` (ms), `notes`, `status` (`pending`, `current`, `past`), `live_set_id` (the game `sets` row once published), `created_by`, `created_at`, `published_at`, `ended_at`. |
| `setter_climbs` | `id`, `set_id` (setter set), `wall_id`, `color_id`, `grade` (V number, null = no grade), `status` (1–7), `setter_ids_json`, `tags_json` (VEKT's 18 skill ids), `risk`, `intensity`, `complexity` (0–3), `notes`, `name`, `gem`, `benchmark`, `points`, `pin_x`, `pin_y` (gym-map frame, the same one `climbs.pin_x/pin_y` use), `date_set`, `live_climb_id` (the `climbs` row once live), `stripped_at`, `deleted_at`, `version`, `created_at`, `updated_at`. |

Statuses keep Plastic's numbers: 1 Not set, 2–4 shown as "Status 2", "Status 3", "Status 4" (names unknown), 5 Complete, 6 Checked off, 7 Cut short.

Style tags use VEKT's existing 18 skills (terrain, holds, movement), so a setter's tags flow into `climbs.style_tags_json` and the climbers' DNA the same way Plastic's did. Plastic's own tag list isn't known.

### Who can do what

- **Owner** (`OWNER_EMAILS`): admin at every gym; the way the first admin gets in locally.
- **Admin** (head setter): everything below, plus Users, Colours, and taking the gym over from Plastic.
- **Setter**: open gyms they belong to; edit climbs, reset, publish, strip, delete, assignment.
- Anyone else who signs in at `/setter` sees "This email isn't on a gym's setting team yet. Ask your head setter to add you."

Accounts: sign-in uses VEKT's emailed code (locally the code prints in the worker log). A setter's login is the same kind of account as a climber's, but setter access comes only from `setter_staff`, and the setter app never shows climber screens. A climber account gets nothing in the setter app unless an admin adds that email.

### Taking a gym over from Plastic (admin, once)

"Run this gym in VEKT" on the gym page:

- Sets `run_by_vekt = 1`.
- Builds `setter_colors` from the hold colours of the gym's live climbs, named from a small hex → name table, else "Colour N".
- Copies each wall's live set into a `current` setter set, and each live climb into a `setter_climbs` row linked by `live_climb_id`, keeping grade, colour, pin, tags and date.

From then on the sync skips that gym (one early return in `syncTurn`). Locally this is safe; on the live site it would stop Plastic updates for that gym, which needs the owner's yes and is not in round 1.

### Writing to the climber side

| Setter action | What happens in the game tables |
|---|---|
| Edit a live climb | The matching `climbs` row gets the new grade label and number, hold colours, pin and style tags. |
| Add a climb to the current set (fill-in) | A `climbs` row is inserted into the live set (next `spatial_index`, pin = the wall's label point if none placed), as the sync does for an added climb. |
| Strip or delete a live climb | `climbs.removed_at` is set. Climb rows are never deleted (ascents point at them). If the wall has no live climbs left, `endSetAndBank` runs and the map shows the wall stripped. |
| Publish a set ("Set wall now") | If the wall has a live set: `endSetAndBank`. Then `startNewSet` with the set's climbs (`sourceId` = setter climb id, which is how `live_climb_id` gets linked). The old current setter set becomes `past`. |

Grade label: `V{n}`, or `V?` with no grade, as the sync writes it today.

### Worker API (`apps/worker/src/setter/`, mounted at `/api/setter`)

- `GET /me`: the signed-in email and its gyms and roles.
- `GET /gyms/:slug`: gym, `run_by_vekt`, walls (name, current set date, climb count, pending set, stale), colours, staff.
- `POST /gyms/:slug/adopt` (admin).
- `GET/POST/DELETE /gyms/:slug/staff` (admin): list, add by email with role and name, remove.
- `GET/POST/PUT /gyms/:slug/colors` (admin).
- `GET /walls/:id`: the wall's drawing (polyline, zone, the gym's pads near it), its current and pending setter sets with climbs, and past sets (names and dates).
- `POST /walls/:id/sets`: create a set from `{name, setDate, notes, distribution: [{colorId, counts: {grade: n}}], setNow}`. Full reset.
- `POST /sets/:id/fill`: add blank climbs from a distribution (fill-in).
- `POST /sets/:id/publish`.
- `POST /climbs` (one climb into a set), `PUT /climbs/:id` (with `version`), `POST /climbs/strip` (`{ids}` or `{setId, colorIds}` or `{setId, tags}`), `DELETE /climbs/:id`.
- `GET /gyms/:slug/assignment?date=YYYY-MM-DD` and `GET /gyms/:slug/set-dates`.

Every route checks the session and `setter_staff` for that gym. Bodies are checked with zod schemas in `packages/shared/src/setter.ts`.

### Screens (`apps/web/src/setter/`)

The climber shell (tab bar, gates) is skipped for `/setter/*`, as it is for `/tv`. Look: VEKT's tokens (white / `#121214` pages, indigo, Chivo, pill buttons, Remix Line icons). Layout follows Plastic: a sidebar of sections on desktop; on a phone the sidebar becomes a menu button in the top bar.

| Route | Screen (Plastic equivalent) |
|---|---|
| `/setter` | Sign in, then pick a gym (Login / Gym list) |
| `/setter/$gym` | Gym: walls list with set date, climb count, stale and pending marks; "Run this gym in VEKT" for admins (Gym overview) |
| `/setter/$gym/wall/$wall` | Wall: drawing with dots, climb list with sort and filter, select climbs to strip or delete, strip by colour or tag, Reset, Fill-in, publish the pending set, switch between current, pending and past sets (Wall / set) |
| `/setter/$gym/wall/$wall/reset` | Reset: full or fill-in, name, date, notes, colour × grade grid with "Use current set counts", projected counts, Create pending / Set wall now (Wall reset) |
| `/setter/$gym/climb/$climb` | Climb: every field above, location by tapping the wall drawing (Climb editor) |
| `/setter/$gym/assignment` | Assignment: date picker over set dates, every set on that date with its climbs, setters and statuses (Assignment) |
| `/setter/$gym/users` | Users: add by email with name and role, remove (Settings → Users) |
| `/setter/$gym/colors` | Colours: name, colour, second colour, grade range, order (Settings → Colours) |

The wall drawing is a top-down SVG in the gym-map frame: the wall's line and zone, the pads around it, and a dot per climb in its hold colour. Tapping in the climb editor sets `pin_x/pin_y` in that frame, which is the frame the climber map already turns into its 3D pins. On a phone the drawing sits above the list and the dots are big enough to tap.

### Built in two PRs

- **A:** migration, `setter_gyms` sync skip, staff and sign-in, colours, adopt, gym and wall screens, climb editor with location and versioned edits mirrored to live climbs, Users, Colours.
- **B:** reset (full, fill-in, pending, set now), publish, strip (selected, by colour, by tag), delete, Assignment, checking the climber map end to end.

### Checks

- Worker: vitest route tests on the in-memory D1 (`apps/worker/test/d1.ts`) for each route, the role checks, the version conflict, adopt, publish banking and the map read after publish.
- Browser: the local worker and web dev server with Silver Street seeded, clicked through as a setter at 390 px and at desktop width, with screenshots of each screen's end state and of the climber map after a publish.
- Typecheck and the existing unit tests stay green. Test runs that rewrite `docs/screenshots/` or `apps/web/e2e/fixtures/sst-gym.json` are put back.

## Left to the builder

Component structure, query keys, exact SQL, icon choices, sort and filter details, empty states, how the colour × grade grid wraps on a phone.
