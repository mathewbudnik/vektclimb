# Plan: session history (1b, lap 14)

Owner yes (decide #9). Model screen: Strava's You tab activity list. It also closes lap 9's gap: sends saved outside hours were stored but no screen showed them.

## Data
`GET /api/me/sessions`, signed in only, with `Cache-Control: private, no-store`.
- **What a session is:** the player's ascents at the gym grouped by **gym-local calendar day**. Use the timezone in `gyms` (SST = America/Chicago), and get the day right across midnight UTC.
- **Window:** the last 12 weeks, newest first.
- **Each session:** `{ day: 'YYYY-MM-DD', start, end, sends, flashes, scored, xp, walls: string[], climbs: [...] }`.
  - `sends`: all of that day's ascents.
  - `scored`: the counting ones (`counts_for_territory = 1` and the hold has passed).
  - `xp`: the sum of `xp_ledger` rows tied to those ascents. Check how `routes/log.ts` writes `ref_id`.
  - `climbs`: `{ ascentId, at, grade label, hold name (shared holdName), wall, flash, scored, reason|null }`.
- **`weeks`:** the last 8 gym-local weeks starting Monday, `{ weekStart, sends }`, oldest first, with zero weeks included.

## UI (Profile)
- A new **"Sessions"** section on Profile, placed above the existing banked-set "History" section.
- **Weekly volume line:** a small inline SVG, 8 points.
  - It uses the `--cobalt` token (indigo, because the data is yours).
  - It carries an accessible label, "Sends per week, last 8 weeks: 0, 0, …, 4".
  - Its text is 12 px or larger, with tabular figures.
- **One card per session:**
  - date, e.g. "Thu 26 Nov"
  - the walls
  - "4 sends · 1 flash"
  - "+40 XP"
  - When some sends didn't score, add "2 not scored" in muted text.
- Tapping a card expands its climbs inline: an accordion button with `aria-expanded` and a 44 px target. Each row reads "V4 Purple on Arch", plus "Flashed" if flashed, plus "Not scored: outside hours" when there is a reason.
- **States:**
  - Loading.
  - Empty: "No sessions yet. Log a climb and it shows up here."
  - Error, with Retry.
  - Signed out: the section isn't shown, because Profile already handles signed out.
- Copy rules: sentence case, no `//` separators, tokens only, 12 px or larger.

## Tests
- Worker, `test/sessions-route.test.ts`:
  - two days produce two sessions
  - a send at 23:30 Chicago and one at 00:30 the next local day fall in different sessions, even though both are on the same UTC day or across it
  - an unscored send is counted, with its reason
  - XP sums
  - another player's sends are left out
  - sends older than 12 weeks are left out
  - weeks: 8 entries, zero weeks included
  - signed out → 401
- e2e, `apps/web/e2e/sessions.spec.ts` (mocked API like profile.spec), at both viewports:
  - the cards render
  - expanding a card shows its climbs
  - empty and error states
- Done: worker and web tests green, tsc clean, sessions e2e plus profile e2e pass.
