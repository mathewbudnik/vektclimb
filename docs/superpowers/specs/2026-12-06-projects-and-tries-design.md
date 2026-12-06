# Projects and tries (2026-12-06)

KAYA's core that VEKT lacks: mark a climb as a project, count your tries on it, and see "Sent on the 6th try" when it goes. Built to the Strava pass (`2026-12-06-strava-pass-design.md`) and DESIGN.md's game feel (facts, no cheers).

**Reference.** TopLogger's climb screen (Google Play listing, screenshot 2) ends in three round buttons side by side: Flash, Top, + Try. KAYA's gym climb list (Play listing, screenshot 8) has a bookmark on the gym sheet, and its profile keeps a Lists tab beside Ascents (screenshot 6). Neither listing shows a full project screen, so the list itself follows the Strava-pass row pattern.

**Mockup.** `projects-attempts/mockup.html` (390 px, `#dark` for black) and the two PNGs beside it.

## What a climber can do

1. **Wall sheet.** Tap a climb row (it already highlights the climb on the map). The picked row opens one line under it: **+ Try**, the count ("5 tries"), **Undo**, and a **Project** bookmark on the right. Each + Try is one tap, saved at once; there is no form. Log, Sent and Flash on the row work as before.
2. **Row meta.** Any row with state shows it under the grade: "Project · 5 tries", "5 tries", or "Project".
3. **Flash means first try.** Once you've logged a try on a climb, its chip cycles Log → Sent only, and the Flash button is gone. The footer hint says so.
4. **Tick moment.** One fact row, "Tries · Sent on the 6th try" (or "Flash · first try"), with "Project" on the right when it was one. Several sends in one log show one row per send that has a count. Nothing shows when the count is unknown (no tries logged and not a flash).
5. **Projects screen** (`/projects`). Stats (Open / Sent / Tries), then Open projects (hold dot, grade and hold, wall · gym, tries, set date), an 8 px band, then Sent projects ("6th try" or "Flash", wall · date). Tap a row to open its wall on the map. A line at the bottom says only you see them and that a project leaves when its set comes down.
6. **Entry points.** The picked row's Project button shows "Projects" as a link once at least one is marked, and You gets one row ("Projects · 3 open", `ProjectsEntry`). You is owned by the Progress session, so its mount is a one-line ask in the PR.

## Decisions (Claude's call, open to veto)

- **Tries don't change XP or territory.** They're a record. The game's scoring is specced and balanced; paying for falls would reward logging falls. A send scores as it always has.
- **One exception, and it touches scoring:** a send with tries logged before it can't be a flash. Flash means first try, and a flash pays more than a send in `sendPoints`. The client stops offering Flash once you've tried, so the predicted payoff matches, and the server forces `is_flash = 0` when the send carries a count above zero. A climber who logs no tries can still mark a flash as today.
- **Tries count only before the first send.** After a climb is sent, + Try is gone for it. "Sent on the Nth try" is the tries before the send plus one, frozen on the ascent row when it's logged (`ascents.tries_before`). A repeat send has no count.
- **A session's tries** are the tries logged on that gym-local day at that gym. `GET /api/me/sessions` gains `tries` on a session and `sentOnTry` on each climb. A day with tries and no sends doesn't appear as a session yet, because sessions are built from sends; that's listed as open below.
- **Private, always.** Projects and tries are only ever read by their owner (`/api/me/*`, `private, no-store`). Nothing goes in the gym payload, the feed or Crew. There is no public switch in this pass.
- **Stripped sets drop projects at read time.** A project whose climb is gone (set archived or climb removed, the same test `GET /api/me/sent` uses) isn't listed. Nothing is deleted, so a re-synced climb comes back. A sent project stays under Sent while its set is up, then leaves too.
- **Deleting an account** removes the new rows with the rest (`purge.ts`), and the data export includes them.

## Data

- `climb_tries (user_id, climb_id, gym_id, day, tries, updated_at)`, primary key `(user_id, climb_id, day)`. `day` is the gym-local day.
- `projects (user_id, climb_id, created_at)`, primary key `(user_id, climb_id)`.
- `ascents.tries_before INTEGER NULL`.

## API

- `POST /api/climbs/:id/tries` `{ delta: 1 | -1 }` → `{ tries }`, the climb's total before any send. A minus never goes below zero. 409 `sent` once the climb is sent.
- `PUT /api/climbs/:id/project` `{ on: boolean }` → `{ ok: true }`.
- `GET /api/me/climbs?gym=<slug>` → `{ climbs: { [climbId]: { tries, project } } }` for that gym's current climbs that have either.
- `GET /api/me/projects` → `{ open: ProjectRow[], sent: ProjectRow[], tries }`, where `tries` counts tries on every listed project, sent ones included.
- `LogSend.tries?: number` is the count the phone showed at LOG, so a try still in flight can't race the send. The server stores the larger of it and its own sum. `LogAccepted.sentOnTry?: number | null` comes back on fresh and replayed sends.

## Open

- Mount `ProjectsEntry` on You (Progress session's file).
- Show `sentOnTry` and `tries` in the Sessions list (Progress session's folder).
- A tries-only day as its own session.
- A wall-sheet + Try while offline is lost, not queued; the count quietly rolls back. Queue it, or at least say so.
