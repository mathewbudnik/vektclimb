# Weekly goal and streak (2026-12-06)

## Why

VEKT is missing what makes Strava and Duolingo bring people back each week: a goal you set and a streak you keep. The owner wants both, done in VEKT's "Game feel": facts, not cheers. The owner rejected the first mockup, which added a bar under the old This week block, as too thin: "three sets of numbers stacked", a "lackluster" line, not built the way fitness apps (Strava, Apple Health) build a week. The approved v2 rebuilds This week as one weekly module.

## Owner decisions

- **Goal unit:** sessions per week, from 1 to 7. A session is a gym-day with at least one logged climb, the same gym-day `/api/me/sessions` uses.
- **Streak:** consecutive weeks with the goal met. Each week is judged by the goal in force that week, so changing the goal never rewrites past weeks. Weeks with no goal in force count when they have at least one session. This week joins the streak only once it's met; until then the streak runs to last week.
- **Weeks:** Monday to Sunday, gym-local, the same as the rest of VEKT.
- **Notifications:** none in this task.
- **Look:** the v2 mockups (`goal-streak/v2-light.png`, `goal-streak/v2-dark.png`, source `goal-streak/v2.html`).
- **Accent colour:** the owner raised replacing indigo. That's a separate session. This work uses the tokens only (`--bar`, `--indigo`, `--tile`, `--hair-strong`), so a new accent flows through.

## Goals

1. This week on You becomes one module, top to bottom:
   - **Header:** "This week", the date range ("Mon 1 – Sun 7 Dec") under it, and on the right "Set a goal" or "Edit goal". When a past week is picked it reads "Week of 13 Oct" with "Back to this week".
   - **Hero:** a ring (sessions/goal, `n/g` inside), then "2 of 3 sessions" and under it "6-week streak", or "Goal met · 7-week streak". With no goal: no ring, "2 sessions", then "Climbed 8 weeks in a row". A streak of 0 leaves its part out. No "best" here (Claude's call): Personal bests already holds the longest run of weeks climbing, and a second best would be one number too many.
   - **Day strip:** M–S. Climbed days are an indigo dot with a tick, today has a fg ring, past days without a climb are a hairline ring, and future days a fainter ring.
   - **Stats:** Sends, Flashes and Hardest (grade), each with a muted line under it. For Sends and Flashes that's "+3 vs last week", "−2 vs last week" or "same as last week" ("vs week before" for a picked past week). For Hardest it's "Arch, Wed", or "–" when the week has no graded send.
   - **Chart:** "Sessions, last 12 weeks", one bar per week. Bars are `--bar` when that week met its goal, `--hair-strong` when not, and this week, unmet, is a soft accent. A dashed fg line marks the current goal, labelled "Goal". The y axis shows 0, 2 and 4, and more if needed. Under the bars sit sparse date labels and "This week". The current streak is bracketed above its bars with "7-week streak", or "8 weeks in a row" with no goal. Tapping a bar picks that week, and the module shows it.
2. **Goal sheet** (bottom sheet, opened from the header link):
   - "Weekly goal". "Sessions per week. A session is a day you log at a gym."
   - The 1–7 `Segmented` control.
   - The line "You climbed 3 or more times in 8 of the last 12 weeks." It follows the pick.
   - "Your streak counts the weeks you meet it." When a goal already exists, the line reads "The new goal starts Monday 8 Dec. This week keeps 3."
   - A "Save goal" pill, and a "Remove goal" text button when a goal is set.
3. **After logging:** one `Row` on the tick moment, "Week goal · 3 of 3 sessions" with the aside "7-week streak". It shows only when this log moved this week from below the goal to meeting it. No full-screen moment.
4. The goal history is in the data export (`weeklyGoals`) and goes with account delete (`weekly_goals` joins `OWN_TABLES` in `purge.ts`).
5. With no goal, the streak is exactly Progress's `currentRun` (weeks with a session, ending this week or last). One shared run helper in the worker computes both.

## Non-goals and anti-goals

- No push, no "streak at risk", no freezes, no repair.
- No full-screen celebration, confetti, emoji, flame or cheering copy.
- No goal for sends or grades.
- The helix stays in Climber DNA, not in this module. The owner floated it; Claude's call is that it would be a second helix right above the first, and This week is about what you did, not who you are.

## Approaches considered

- **A. Goal history table plus one weeks endpoint (picked).** `weekly_goals(player_id, week_start, sessions NULL = no goal)` holds one row per change, effective from that Monday. `GET /api/me/weeks` reads all of the player's ascents (as Progress does) and returns 12 weeks of detail, the goal, the current streak and the best streak. `PUT /api/me/goal` writes the row (see When a change takes effect). This is the only option that honours "judged by the goal in force that week".
- B. A `weekly_goal` column on `players`. Simpler, but it judges history by today's goal, against the owner's decision.
- C. Adding the goal to `/api/me/sessions`. That endpoint is limited to 12 weeks, so the streak would cap at 12.

## Data

Migration `0034_weekly_goals.sql` (beta-video holds 0033):

```sql
CREATE TABLE weekly_goals (
  user_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,          -- Monday, YYYY-MM-DD, gym-local
  sessions INTEGER CHECK (sessions IS NULL OR sessions BETWEEN 1 AND 7),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, week_start)
);
```

**When a change takes effect (Claude's call):** a goal set while no goal is in force and no change is pending starts this week (the first goal ever, or setting one again after a removal took effect). A week with no goal is already met at 1 session, so a new goal can only raise the bar. Every other change, including removing the goal, starts next Monday (upsert of next Monday's row, so several changes in one week keep the last; setting it back to the goal in force deletes that row, so nothing stays pending). So a week's goal never moves while the week runs: no lowering it on Sunday to meet the week, no raising it after meeting it to undo the week, and the after-logging row can't fire twice. `GET` returns `nextGoal` when a change is waiting. The goal for week W is the row with the greatest `week_start <= W`. With no row, there's no goal.

### `GET /api/me/weeks` → `Weeks` (Zod in `packages/shared`)

```ts
{
  goal: number | null,               // in force this week
  nextGoal: { sessions: number | null, from: string } | null, // a change waiting for Monday
  streak: number,                    // consecutive met weeks ending this week (if met) or last week
  bestStreak: number,                // longest run ever, same rule
  weeks: Array<{                     // 12, oldest first, the last is this week
    weekStart: string,               // Monday
    goal: number | null,             // in force that week
    sessions: number,
    met: boolean,
    sessionDays: Array<{ day: string, gym: GymSlug, ascentIds: string[] }>, // one per session, oldest first
    sends: number,
    flashes: number,
    hardest: { grade: number, wall: string, day: string } | null,
  }>,
}
```

- Weeks bucket by the default gym's clock, like Progress. A session's day is its gym's local day, like Sessions.
- Sends and flashes count ascents the same way the old This week did (`groupSessions` sends), so the numbers don't change for anyone. Hardest is the highest `grade_numeric` among that week's ascents.
- The streak and best streak walk every week from the first ascent to now. A week with no sessions is always unmet.

## Web

- `sessions/WeekModule.tsx` replaces `WeekSummary` in Profile's left rail. It holds the header, hero, ring, day strip, stats and chart. It's one component file plus small pure helpers in `sessions/weekCopy.ts`, unit tested.
- `sessions/GoalSheet.tsx` is the bottom sheet, built on the app's existing sheet pattern (focus trap, Esc, scrim).
- `useWeeks` uses query key `['weeks']`. `useLogQueue` invalidates it after a flush, next to `PROGRESS_KEY`.
- On the tick moment, `useWeeks` is read after the flush the same way `useProgress` is. The row shows when this log is what met the goal: this week has `goal !== null`, and `before < goal <= sessions`, where `before` counts this week's sessions that hold at least one ascent the server did not just accept. That covers queued offline days that jump past the goal, and late-flushed earlier ascents. No snapshot is taken before the log, so `WallSheet.tsx` (beta-video's area) isn't touched. A pure helper `goalMetBy(weeks, ascentIds)` sits in `packages/shared`, like `bestsSetBy`.
- Desktop: the module sits in the existing 4-column left rail, and the chart scales to the rail's width.

## Left to the builder

- The exact SVG layout and label density of the chart, within the mockup.
- Text alternatives: the ring and chart get `aria-label`s that state the numbers, and bars are buttons named by week.
- How the date range formats (`en-GB`, UTC on the YYYY-MM-DD strings).
