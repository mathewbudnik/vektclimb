# Divisions as a weekly league: design

Status: draft for the owner's approval, 2026-11-25 (second pass: every piece now names the proven app it copies).
Agreed with the owner on 2026-11-25:
- grade is identity, the league is weekly effort;
- the badge shows the consistent grade, with the hardest send beside it;
- the 3D planes become the league floors, showing the current gym;
- one league per gym;
- stored floors with live scores (approach A).

**The rule for this doc:** nothing is invented. Each piece copies a shipped design from Duolingo, Strava or Kaya, then states the one change VEKT makes and why. Where the sources disagree, the doc says so and names what to check in the real app.

## Intent

The Divisions tab does what Duolingo's Leagues tab does: a weekly race against about 30 people, with a green line to go up, a red line to go down, and a clock. The board borrows from Strava's club leaderboard: this week and last week, and your row always in view. The grade badge copies Kaya's Climbing Level: how hard you consistently climb. So a climber sees "Gold league, V6 climber, Hardest V7": what they did this week, and who they are.

## The model, piece by piece

| VEKT piece | Copies | What the original does | VEKT's tune, and why |
|---|---|---|---|
| Weekly league | **Duolingo Leagues** | Weekly board of 30 users, ranked by XP earned in 7 days. Top finishers go up a league, bottom finishers go down. [DoF][dof] | Ranked by **veks** earned at this gym this week. Veks are VEKT's XP. |
| Number of floors | **Duolingo, at launch** | Leagues started with 5 tiers and grew to 10 as the player base climbed. [Duolingo blog][duo-lb] | **Start with 5 floors** for one pilot gym, and add floors when the top one fills, as Duolingo did. Ten floors at one gym would leave most of them empty. |
| Floor names | **Duolingo** | Bronze, Silver, Gold, Sapphire, Ruby, Emerald, Amethyst, Pearl, Obsidian, Diamond. [WGTC][wgtc] | Duolingo's first five: **Bronze, Silver, Gold, Sapphire, Ruby.** Placeholders until the art phase names them. |
| Group size | **Duolingo** | 30 per group, assigned at random. [DoF][dof] | Same: **up to 30**, dealt at random. A smaller floor is one group. |
| Promotion count | **Duolingo** | More go up from the low leagues than the high ones. Reported: top 20 from Bronze, 15 from Silver, 10 from Gold, 7 above that, and the sources disagree. [Duolingo Guides][dg] | Same shape, scaled to group size: **Bronze ⅔, Silver ½, Gold ⅓, Sapphire ¼ of the group go up.** In a full group of 30 that's 20, 15, 10 and 7, matching the reported numbers. |
| Demotion count | **Duolingo** | Bottom of the group goes down (reported as bottom 7 of 30, but the sources disagree). There's no demotion from the bottom league. [WGTC][wgtc] | **Bottom ¼ goes down** (7 of 30), with none from Bronze. The top floor has no promotion, as in Diamond. |
| Week end | **Strava club board** | Resets at 11:59 pm on Sunday, in the club's time zone. [Strava Support][strava-clubs] | **Sunday 23:59 in the gym's time zone.** Gym sessions bunch at weekends, so the last weekend counts. |
| Joining | **Duolingo** | Leagues unlock after about 10 lessons. [Lingoly][lingoly] | **Your first logged climb at the gym.** A gym visit is a bigger act than a lesson, and the research's strongest finding is that lowering the bar for what counts raises retention ("one lesson counts"). |
| This week / Last week | **Strava club board** | Ranked members for the current and previous week. Only last week is kept. [Strava Support][strava-clubs] | A **This week / Last week** switch on the board. Older weeks live in the record (below), not on the board. |
| Your row in view | **Strava club board** | On mobile: top 10, then you with the athletes directly above and below. [Strava Support][strava-club-app] | A 30-row board fits Duolingo's full list. When your row scrolls out of view, it **pins to the bottom of the screen**, as Strava keeps you in the window. |
| Row stats | **Strava club board** | Sortable columns: distance, activities, longest, elevation. [Strava Eng][strava-eng] | Sorted by veks. Each row also shows **sends this week** and the **grade badge**. No sorting by grade, so the board never ranks people by how strong they are. The research warns against tier boards that name individuals' weaknesses. |
| Promotion and demotion zones | **Duolingo** | A green promotion zone at the top, a safe middle, a red demotion zone at the bottom, marked on the board. [Gamsgo][gamsgo] | Same three zones. Promotion uses **your ink (indigo)** and demotion uses **rival red**, per DESIGN.md tokens. The zone lines read "Top 10 go up to Sapphire" and "Bottom 7 drop to Silver". |
| Countdown | **Duolingo** | The Leagues tab shows days or hours left in the week. [Stealth Optional][so-end] | "3 days left", then hours on the last day, then "Ends tonight". |
| League ladder at the top | **Duolingo** | A row of league badges, with the current one large and the locked ones greyed. (Seen in the app. The blog shows screenshots only. [Duolingo blog][duo-lb]) | **The 3D slabs are the ladder** (owner's call). Five stacked floors of the current gym. Yours is lifted and in full ink. Floors above you that you've never reached print in grey, as Duolingo greys locked leagues. |
| Week-end result | **Duolingo** | A results screen after the week closes: your rank, and promoted or stayed. (Seen in the app. Secondary sources only.) | On the first open of the new week: a full-screen result (rank, veks, "You're up to Gold"), then Continue. It reuses the tick moment's shell. The promotion animation, where your mark lifts to the next slab, belongs to the moments slice. |
| Grade badge | **Kaya Climbing Level** | "How hard you consistently climb", shown as a level badge. [Kaya blog][kaya-level] | **Consistent grade:** your 4th-hardest send at this gym in 60 days. The engine already computes it (`placeTier`). Shown as a V grade next to your name. |
| Hardest send | **Strava PR medal and Trophy Case** | Your best effort is marked with a medal and kept on the profile. [Strava Support][strava-trophy] | **"Hardest: V7"** beside the badge. It's never taken away: the research says to credit your best and never decay a personal mark (Rocket League). |
| No farming | **Kaya caps, Mountain Project rollback** | Kaya caps ascents per scoring interval. Mountain Project dropped a most-ticks board after it pushed people to repeat routes. [patterns report] | VEKT already pays veks **once per climb, ever**, so repeats earn nothing. New sets are what keep regulars scoring. |

**Not copied, on purpose:**
- Strava's paywall on "where you stand". Users rejected it, and the research flags it.
- Duolingo's Diamond Tournament: VEKT has no top floor crowded enough for one yet.
- Duolingo's gem economy (demotion repair, XP boosts): VEKT has no currency.

## Where the badge shows

- League board rows.
- The You tab header.
- Wall sheet board rows, and later the feed.

This slice covers the league board and the You tab header.

## The Divisions screen

At phone width, top to bottom. The anatomy is Duolingo's Leagues tab, with Strava's switch and pinned row.

```
              Divisions
┌──────────────────────────────────────┐
│  Ruby      ▭▭▭▭  (grey: not reached) │
│  Sapphire  ▭▭▭▭  (grey)              │
│▶ Gold      ▭▭▭▭  ← yours, lifted     │
│  Silver    ▭▭▭▭                      │
│  Bronze    ▭▭▭▭                      │
└──────────────────────────────────────┘
Gold league                3 days left
Top 10 go up to Sapphire
[ This week | Last week ]
 1  Ana    V7   9 sends   420 veks
 2  Sam    V4   8 sends   390 veks
 …
 9  You    V6   6 sends   265 veks   ← highlighted
10  Lee    V5   6 sends   260 veks
──────── Top 10 go up to Sapphire ────────   (indigo)
11  …
──────── Bottom 7 drop to Silver ─────────   (red)
24  …
```

- **Header:** league name, bold, left. Countdown, right. One line under it states the rule, as Duolingo's "Top N advance" line does.
- **Rows** follow Duolingo's row: rank, name, then the right-aligned score.
  - Strava's second stat (sends this week) and the grade badge sit between the name and the score.
  - Ranks 1 to 3 get placeholder medals, as Duolingo does.
  - Your row is tinted and stays pinned when scrolled off.
- **The pass line:** under your row, in muted text: "25 veks to pass Sam". This is the "N more to take it" line the research ranks highest (goal gradient).
- **Tapping a floor** shows that floor's board, read-only. Signed out, Bronze is in focus.
- **States:**
  - **Signed out:** Bronze's board, with no you-row, plus "Log a climb to join the league" and a sign-in link.
  - **Joined, no veks this week:** you're at the bottom with 0 veks: "Log a climb to get on the board". Duolingo also lists 0-XP members.
  - **One player on a floor:** "Just you on Gold this week". No zones, because there's nobody to pass.
  - **Last week:** the frozen final board, with each row's outcome (up, stayed, down).
  - **Offline:** the last board, with when it was loaded, as the map does.

## Rules in full

- **Floors:** 5 to start (Bronze to Ruby). A sixth is added when the top floor has had at least 30 players for 2 weeks running, which is how Duolingo grew from 5 to 10. Adding a floor is a config change, not code.
- **Moving between floors:**
  - Up: the shares above, rounded down, with at least 1 in a group of 2 or more.
  - Down: a quarter, rounded down, from every floor except Bronze.
  - With 5 or fewer in a group: only the top 1 goes up, and nobody goes down.
- **0 veks for the week:** you can't go up. You can go down if you're in the bottom zone.
- **Ties:** whoever reached the total first ranks higher.
- **Inactive players:** 2 weeks with no veks and you're off the board. You keep your floor, and your next vek puts you back on it.
- **Config:** every number above lives in the gym config (`league.*`), so it can be tuned without a deploy of new code.

## Data and API

- **New table `league_members`:** `gym_id`, `week_start` (gym-local Monday as a UTC timestamp), `user_id`, `floor` (0–4), `group_no`, `result` (`up` / `stay` / `down`, null while the week is open), `final_rank`, `final_veks`, `seen_at`. The primary key is `(gym_id, week_start, user_id)`.
- **Rollover:** in the existing 10-minute cron.
  - When a gym's week has ended and the new week has no rows, the job freezes the old week (rank each group, write `result`, `final_rank` and `final_veks`).
  - It then writes rows for the new week for everyone with veks in either of the last 2 weeks, on their new floors, dealt at random into groups of up to 30.
  - Idempotent: a rerun does nothing.
- **Joining mid-week:** a send at a gym with no row for this week inserts one on the player's last floor, or Bronze. Their group is the floor's smallest.
- **Scores are not stored.** A board read sums `xp_ledger.xp` for the group's members in the week window at that gym. A new index on `xp_ledger (gym_id, created_at)` supports it. `xp_ledger` stays append-only.
- **Endpoints:**
  - `GET /api/gyms/:slug/league?floor=N&week=this|last` returns:
    - each row: rank, display name, grade badge, sends, veks;
    - the up and down counts and target floor names;
    - when the week ends;
    - your floor and row;
    - last week's unseen result.
    Signed out, it returns the floor's first group.
  - `POST /api/gyms/:slug/league/seen` marks the result screen as seen.
- **Grade badge:** `{ consistent: number | null, hardest: number | null }` on `me` and on each row.
  - It's computed from your sends at that gym.
  - A stored last-seen value lets the moments slice detect "First V6" and "You're a V6 climber".
- **Refresh:** when the tab opens, and after a log. Live push isn't in this slice; Strava's club board doesn't update live either.

## Goals

- Put the Divisions tab next to Duolingo's Leagues tab and the anatomy matches: ladder on top, league name and countdown, the rule line, ranked rows, green and red zones, your row highlighted.
- The board has Strava's This week / Last week switch, and your row stays in view.
- Every row shows the climber's grade, so the board says "who's racing" as well as "who's winning".
- One league per gym, ready for a future gym picker.

## Non-goals (this slice)

- The gym picker.
- The promotion animation, "First V6" and "You're a V6 climber" moments (moments slice).
- Streaks, the feed, kudos, public profiles, friends, crew leagues, the Diamond Tournament.
- Final art. Medals, league badges and avatars are Phosphor duotone placeholders.

## Anti-goals

- The league never changes who holds walls or which grade division you race in.
- No sorting or ranking people by grade.
- No fake opponents in production.
- No guilt copy: zone lines state the rule; they don't warn.

## Constraints

- The CLAUDE.md hard rules apply:
  - The migration runs locally only; remote needs the owner's yes.
  - No deploy.
  - Commit only when asked.
- The verification rule applies: click through Divisions at 390 px and on desktop, signed in and signed out, including Last week and a floor tap, with screenshots.

## Approaches considered

| Approach | Trade-off | Picked? |
|---|---|---|
| **A. Stored floors, live scores** | One migration and one cron step. Past results are frozen, and the result screen has a record to read. | **Yes (owner)** |
| B. Derive everything from the ledger on demand | No table, but slower every week. Rule changes would rewrite history. | No |
| Front-end-only league | Not fun with real people. | Dropped |

On the screen's framing:
- **Planes become league floors:** picked by the owner.
- **Planes stay as grade divisions behind a switch:** rejected, because it puts two ladders on one tab.

## Local demo player (in this slice)

Signed out, the game is hidden, so this slice adds a seed for the local D1 only (`wrangler d1 execute --local`). It contains:
- a signed-in demo player in a crew, holding walls;
- about 40 players spread over the 5 floors, with veks this week and last;
- a closed last week, so the result screen and Last week tab have data.

Nothing in production can create it.

## To check in the real apps before building

The written sources disagree on these. Screenshots from the owner's phone settle them:
1. Duolingo Leagues tab: badge row, header line, row anatomy, the exact zone labels and colours, and the counts in a full league.
2. Duolingo's week-end results screen.
3. Strava club page, Stats tab: the This week / Last week control and how your row sits when you're outside the top 10.

If they differ from this doc, the doc follows the apps.

## Left to the builder

- Component structure, query shapes.
- How the five slabs fit the current `Planes` fan maths.
- Tints within DESIGN.md's tokens.

## Sources

[dof]: https://duolingo.deconstructoroffun.com/mechanics/leagues
[duo-lb]: https://blog.duolingo.com/duolingo-leagues-leaderboards/
[wgtc]: https://wegotthiscovered.com/fyi/all-duolingo-leagues-explained/
[dg]: https://duolingoguides.com/?p=3081
[lingoly]: https://lingoly.io/duolingo-leagues-in-order/
[gamsgo]: https://www.gamsgo.com/blog/duolingo-leagues
[so-end]: https://stealthoptional.com/apps/duolingo-leagues-end-time/
[strava-clubs]: https://support.strava.com/hc/en-us/articles/216918347-Clubs-on-Strava
[strava-club-app]: https://support.strava.com/hc/en-us/articles/221622188-Clubs-on-the-Mobile-App
[strava-eng]: https://medium.com/strava-engineering/iterating-on-club-leaderboards-f67862cef178
[strava-trophy]: https://support.strava.com/hc/en-us/articles/216918557-The-Strava-Trophy-Case
[kaya-level]: https://blog.kayaclimb.com/?p=58

The research reports this builds on: `reports/Strava UI anatomy for VEKT.md` and `reports/VEKT proven game patterns.md`.
