# The game loop: check-in, rewards, league, logbook (design)

**Date:** 2026-11-30. **Status:** superseded on 2026-12-03, never approved. Rules 1 to 3 and the after-logging screen are replaced by `2026-12-03-log-and-payoff-design.md`. Rules 4 to 7 are parked until after the playtest. The art track is dropped.

This is the umbrella design for six build slices. It fixes the shared rules once. Each slice then gets its own implementation plan.

## Why

The owner sent six iPhone screenshots from vektclimb.com and said the app "doesn't make me want to use the app and push through the divisions". Reading the code showed the cause is a missing loop, not styling alone:

- The after-logging screen has a count-up XP tile, a level bar and a wall line, but hides each one unless the server paid for it. A re-logged climb, or a log the phone could not place at the gym, collapses the screen to a badge and a warning.
- The league is stored and scored per gym, and lists only climbers who logged this week. A quiet week reads "Nobody on Bronze yet".
- You opens on this week's numbers, so a fresh week is a page of zeros.
- The weekly streak, quests and session goals in the rewards spec (2026-11-23) are not built.

The loop every screen must close: **log → reward → progress → next goal.**

## Goals

1. Logging late, from anywhere, works and pays. Nobody has to be on their phone at the wall.
2. Every log ends on a screen that pays something and names the next goal.
3. Profile and league are global: every send at every gym, and later outdoors, shows in the logbook and adds to the division score.
4. Map control stays specific to one gym, and stays honest.
5. Adding a gym is a data change, not a code change.

## Non-goals

- New art. Placeholders stay (Phosphor duotone, the faceted icon set) until the flows are done.
- App Store builds, push reminders, QR or NFC check-in.
- Daily streaks. Streaks are weekly (rewards spec).
- Changing zone podiums, bounties or the territory engine's scoring.

## Anti-goals

- A screen that shows only a warning, a zero, or "nobody yet".
- A rule that punishes a climber for logging after they leave.
- A league anyone can climb by typing from home.
- A design that names Silver Street, Memorial City or Katy.

## Constraints

- Hard rules in `CLAUDE.md` apply: no deploy, push, merge or remote D1 migration without the owner's yes; commit only when asked.
- VEKT is a browser app. It can only notice the climber at the gym while it is open.
- The audience is 18+. Older "13+" wording in the rewards spec is out of date.
- `docs/DESIGN_HANDOFF.md` names files another agent leaves alone for Claude: `Profile.tsx`, `Stack.tsx`, `Board.tsx`, `Planes.tsx`, `WeekResult.tsx`, `DivisionCrest.tsx`, `profile/helix/*`. The helix-phone session has a You mock-up in progress; slice 4 builds on it and does not redraw the helix.
- Never drop the `data-*` attributes the Playwright suites assert on.

## Approaches

**A. Rules first, then one screen per slice (chosen).** Fix what a send is worth, then rebuild each screen on those rules, in the order a climber meets them. Each slice is usable on its own and checked in a browser before the next starts.

**B. Screens first on today's rules.** Faster to something visible, but the after-logging screen and Divisions would be designed around per-gym, location-at-tap rules and then redesigned.

**C. One large build.** One plan and one review for everything. Too much to check the way a climber uses it, and nothing ships until all of it does.

A was picked because the owner's two complaints (a log that pays nothing, a league that is empty) are rule problems that the screens only expose.

## The rules

### 1. Visit check-in *(owner: "One check-in per visit", 2026-11-30)*

This replaces the 2026-11-27 decision "Logging is locked to the gym the location check places you in".

- **What a check-in is.** Whenever VEKT is open and the phone's position passes the existing gym check (`isGeoVerified`, 150 m radius), the worker records a visit: one row per player, gym and gym-local day, with first-seen and last-seen times. A log sent with a passing position also records one.
- **No coordinates are stored in the visit row.** It holds only the fact and the times. Visits are included in the data export and removed by account deletion.
- **No extra tap.** The app checks on open and on return to the foreground, at most once every few minutes.
- **The climber can see it.** The map's app bar and the log sheet show one of three states:
  - "Checked in at {gym}"
  - "Not checked in" (location is allowed, but the phone is not at a gym)
  - "Location is off" with the one-line fix
- **Logging deadline *(Claude's call)*.** A send is **proven** when the player has a visit at that gym and logs it before the end of the next gym-local day. The log sheet offers "Today's visit" or "Yesterday's visit" when both exist.

### 2. What a send is worth

| | Proven (visit on record) | Unproven (no visit) |
|---|---|---|
| Logbook | yes | yes |
| Level XP | full | full |
| Weekly streak and quests | counts | counts |
| League score | full | counts up to a weekly cap |
| Territory, podiums, bounties | counts | never |

- **Cap *(Claude's call)*:** unproven sends add at most 100 league XP a week (ten sends at today's 10 XP).
- **Today's behaviour, for contrast.** Every first send of a climb already pays 10 XP into the one ledger the league sums, whether or not the phone was at the gym. So the cap tightens the league, and the visit loosens territory.
- **One ledger, two totals.** `xp_ledger` gains a flag for "counts for the league". Level sums every row. League standings sum flagged rows only.
- **Everything lands when it is logged.** A late send takes effect on the wall, and its XP lands in the league week, at the moment it is logged. Nothing reaches back into a closed week, a paid podium or a paid bounty. A Sunday visit logged on Monday scores in Monday's week.
- **Repeats *(Claude's call)*:** a repeat of a climb pays 3 XP (the rewards spec's lap), once per climb per day, so a re-log is never worth nothing.

### 3. The existing log reasons under the new rules

| Reason | Today | New |
|---|---|---|
| `unverified` | position at tap not at the gym | no visit on record for that gym and day |
| `outside_hours` | tapped while the gym is closed | retired for proven sends: a visit already proves presence |
| `stale` | tap older than 24 hours | logged after the deadline; treated as unproven |
| `old_set` | the set ended before the log | unchanged: saved and paid, takes no wall |
| `ungraded` | climb has no grade | unchanged |
| `held` | a big jump above the player's tier waits before counting | unchanged |
| `set_ended_before_tap`, `rate_limited`, `unknown_climb` | rejected | unchanged |

### 4. Global league *(owner, 2026-11-27 and 2026-11-30)*

- One weekly league for everyone. Groups mix climbers from every gym.
- `league_members` drops `gym_id` from its key. Existing Silver Street rows become the first weeks of the global league.
- The score sums league-flagged XP across every gym, both disciplines, and later outdoor sends.
- The league has its own timezone setting (America/Chicago to start). It does not borrow a gym's.
- Zone podiums and bounties stay per gym. Their XP still counts in the league.
- **Who is in a group *(Claude's call)*.** At week open, every player who logged in the last two weeks is dealt into a group and shows with 0 until they log. A player who logs for the first time joins mid-week, as today.
- **When a group is thin *(Claude's call)*.** If a group has fewer than five climbers, the board adds one marker row, "Promotion line", at last week's promotion score.

### 5. Weekly streak and quests *(rewards spec, 2026-11-23)*

- **Streak.** Counted in weeks: consecutive weeks with at least one logged session, anywhere. Derived from the logbook; nothing new is stored.
- **Weekly goal.** Three sessions in a week pays 50 XP once.
- **Quests.** Three personal quests per week at 25 XP each, drawn from a small catalogue by player and week so they are stable and need no storage until claimed. Starting catalogue:
  - send five climbs
  - send on three different walls
  - flash two climbs
  - climb on two different days
  - send one climb at or above your usual grade
- Progress is derived from the week's sends. Completing a quest pays once (an idempotent ledger row). Quest XP counts for level and league.
- The Crew screen's existing "Weekly Crew Quest" banner is not changed here.

### 6. Gyms as data

- The fixed list in `packages/shared/src/gyms.ts` moves into the `gyms` table (name, Plastic ids, position, disciplines, playable, hidden walls, map turn). The web app reads the list from the API. `GymSlug` becomes a checked string.
- Adding a gym becomes: insert the row, run the Plastic snapshot, seed pads when traced.

### 7. Outdoor climbs and gyms VEKT has not mapped *(owner, 2026-11-30)*

- A short "log elsewhere" flow: place (free text, with recent places offered), discipline, grade, sent or flashed, date.
- These are always unproven: logbook, level, streak, quests, capped league. No territory.
- They need an ascent that has no Plastic climb, and a ledger row with no gym.

## The screens

All three follow the app's light and dark themes through the tokens. The after-logging screen stops being a fixed light page.

### After logging (Duolingo lesson complete)

Always, in this order, with one **Continue** button:

```
        [ tick badge ]
        Climbs logged!
   The Arch · Core            <- where, and tier
   +30 XP                     <- counts up; never hidden
   Level 4  ▓▓▓▓▓▓░░░  70 to Level 5
   Week streak 3 · 2 of 3 sessions this week
   Quest: Send on three walls   2/3
   4th in Bronze · 20 XP to move up
   You took The Arch from Lena  <- only when it happened
              [ Continue ]
```

- A row appears when it has something true to say. XP, level and the league line always do.
- **Unproven log:** the same screen, plus one grey line under the XP: "Logged without a check-in. Counts for your level and league, not for walls." No warning takes the place of the reward.
- **Saving, queued and failed states** keep today's behaviour.
- Level-up keeps the helix moment from the mock-ups the owner liked (`docs/screenshots/v2-mockups/send-solo-helix-triad.png`), using the existing helix component.

### Divisions (Duolingo leagues)

```
  [ crest ]  Bronze            ends in 3d 4h
  You are 4th · 20 XP to move up
  ──────────────────────────────
  1  Lena      V5   180
  2  Sam       V4   150
  3  Priya     V4   120   ↑ promotion line
  4  You       V3   100
  5  Jo        V3     0
```

- The hero card always states the player's rank and the gap to the next line (up, or safe from the drop).
- Rows show for everyone in the group, including zeros.
- **Before a player's first log:** the group they would join, with "Log a climb to enter Bronze".
- Each row shows the climber's home gym as a small label, since the league is now global.

### You (Strava You plus KAYA logbook)

- Lifetime first: level, total sends, hardest grade, week streak. Then this week, with the weekly goal and the three quests.
- Logbook: every session at every place, newest first, each headed with the place name.
- The helix follows the helix-phone mock-up.

## Build slices

Each slice has its own plan, its own worktree off `multi-gym`, and ends with a browser check at 390 px and desktop with screenshots.

1. **Check-in, send worth, after-logging screen.** Rules 1 to 3 and the first screen. This answers the original complaint.
2. **Streak and quests.** Rule 5; adds the rows to the after-logging screen and to You.
3. **Global league and Divisions.** Rule 4 and the second screen.
4. **You and the global logbook.**
5. **Gyms as data.** Rule 6.
6. **Outdoor and unmapped gyms.** Rule 7.

**Art track (runs alongside the six slices):** see "Art track" below. Screens are built with a fixed slot for each asset, so finished art drops in without layout changes.

**Who builds what:** plans and the final review of each slice run on Fable. Tasks that touch several files run on Sonnet. Tasks whose plan gives the exact code run on Haiku.

## Art track *(owner, 2026-11-30)*

The owner asked for a tool-based way to replace every asset that is drawn in code or reads as generic, because redrawing from descriptions "is not working well". This reopens art earlier than the 2026-11-24 reset planned; it runs beside the flows and does not block them.

**The problem to solve:** each past round (hand-coded SVG, generated identity directions, generated sprites) made assets one at a time, so they never read as one set.

**Approach *(owner picked "3D objects in Blender")*:**

- **One Blender scene is the source.** One light setup, one camera angle, one set of materials in VEKT's inks (DESIGN.md tokens, light and dark themes). Every game object is modelled and rendered through it by script, so the set matches by construction. A change of look is one change to the scene and a re-render.
- **The forms are abstract *(owner, 2026-11-30: "unique 3D type of abstract art that we were going with")*.** They follow the agreed art direction: El Lissitzky's Proun 1D and Proun 99 and Stankowski's Berlin layout, with solid shapes, few pieces, negative space, riso inks and metallic podiums. Each asset is a small composition of solid volumes, not a literal picture of a trophy or a flame. The pilot tests whether these read clearly at icon size.
- **What it covers:** division crests, quest and reward tiles, podiums, the tick badge, game icons on the tab bar, empty-state pieces.
- **What it does not cover:** plain interface icons stay on Phosphor duotone. Figma stays the place for flat layout work and colour variables.
- **Files:** the scene, the scripts and a manifest live in the repo (`art/`), with renders exported to `apps/web/public/assets/`. Each asset has one named slot in the app at a fixed size.
- **Rejected:** flat vectors in Figma (closer to what has not landed), and more image generation from prompts (no shared source).

**Steps:**

1. **Inventory.** Every code-drawn or generic asset: where it appears, its size, its states. Starts from `docs/ART_REQUESTS.md` and `docs/brand/2026-11-23-asset-audit.md`.
2. **Pilot of five** that appear together on one screen: a division crest, a tab icon, a quest tile, the tick badge, an empty-state piece. Placed in the app and judged by the owner on a phone, in light and dark.
3. **Produce the rest** from the same scene, only after the pilot passes.

**Limits:**

- Blender must be installed on the owner's Mac first (it is not, as of 2026-11-30).
- These are assets Claude builds with a tool. They are for free interface art only. Anything sold still waits for a human artist (business model, 2026-11-27).
- The owner's earlier art reactions (`vekt-parked-identity`) are background: climbing imagery did not land, and flat abstract marks did not either. The pilot is where 3D abstract forms are judged; if they do not read at small sizes, the fallback is the same scene with more object-like forms.

## Left to the builder

- Table and column names for visits, the league flag, quest claims and place-only ascents.
- How the web app throttles the check-in call.
- How a global week close gathers podiums from every gym's room.
- Whether the `xp_ledger` change is a rebuild or added columns.
- Exact copy beyond the lines quoted above, following DESIGN.md's voice rules.
