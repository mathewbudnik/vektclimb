# Plan: in-app notifications inbox (1b, lap 12)

Owner yes (decide #6): in-app inbox first, no push. Strava's notification list is the model screen: a bell in the app bar with an unread dot, then a plain list, newest first.

## Approach
The inbox is **derived at read time** from tables that already exist; nothing new gets written when an event happens. Only the "seen" marker is new.

| Item | Source | Text (sentence case, no points promises) |
|---|---|---|
| Wall taken | `layer_events` with `type = 'lost'`, `user_id` = me (same query shape as `routes/replay.ts`) | "Ana took Arch" + tier name ("Base"). If `prev_user_id` is null, "You lost Arch". |
| New set | `sets` at the gym with `started_at` in the window | "New set on Arch" + "3 climbs to scout" (unlocked climbs with fewer than 5 scouts). Leave out the scout line when that is 0. |
| League week ended | `league_members` rows for me with `result` not null | "Week ended: you finished 3rd" + "Promoted to Silver" / "Stayed in Bronze" / "Moved down to Bronze" (use the existing division names from `@vekt/shared`). |
| Crewmate sent | counting `ascents` by players in my crew (not me) | "Sam sent V4 Purple on Arch" (flash says "flashed"). |

Window: the last 14 days, 50 items at most, newest first. Display names only, never emails or birth years.

## Files
- `apps/worker/migrations/0013_inbox_seen.sql`: `ALTER TABLE players ADD COLUMN inbox_seen_at INTEGER`. Mirror it in `src/db/schema.ts`. Local D1 only.
- `apps/worker/src/routes/inbox.ts`, mounted at `/api/me/inbox` (or added to `routes/me.ts`):
  - `GET` → `{ items: InboxItem[], unread: number }`. Auth required; `Cache-Control: private, no-store`.
  - `POST /seen` → sets `inbox_seen_at = now`, returns `{ ok: true }`.
- `packages/shared/src/api.ts`: `InboxItemSchema` `{ id, kind: 'wall_taken'|'new_set'|'league_week'|'crew_send', at, title, detail: string|null, wall?: string }` and `InboxSchema`.
- `apps/web/src/inbox/InboxBell.tsx`: a 44 px Phosphor duotone `Bell` button for the `Frame` `action` slot. It shows an unread dot (`--vermilion`), and its aria-label is "Notifications, 2 unread" or "Notifications". Hidden when signed out.
- `apps/web/src/screens/Inbox.tsx`, route `/inbox`:
  - `Frame title="Notifications"` with a back control.
  - A list of rows: a Phosphor duotone icon per kind, the title (bold), the detail, and relative time with tabular figures.
  - Marks everything seen on open.
  - Designed states: loading, empty ("Nothing yet. Walls you lose, new sets, league results and crew sends show up here."), error with Retry, signed out (sign-in link).
- Put the bell on the Map, Divisions, Crew and You frames, unless a frame already uses `action` (if so, keep the existing action and report it).

## Tests
- Worker (`test/inbox-route.test.ts`, in the style of the existing route tests):
  - each of the four kinds appears
  - another user's lost layer does not appear
  - items older than 14 days are left out
  - unread counts only items after `inbox_seen_at`, and POST /seen zeroes it
  - signed out → 401
- Web unit: relative-time and title formatting if pulled into a helper.
- e2e `apps/web/e2e/inbox.spec.ts` (mocked API, like the other specs), at 390 and 1280:
  - the bell shows a dot, then the list opens with the 4 kinds
  - after opening, the dot is gone
  - empty and error states
- Done: shared, worker and web tests are green; tsc is clean; the inbox e2e plus map and stack e2e pass.
