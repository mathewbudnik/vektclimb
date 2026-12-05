# Log and payoff: the rules under steps 2 and 3 (design)

**Date:** 2026-12-03. **Status:** approved by the owner 2026-12-03. **Branch base:** `multi-gym`.

This replaces rules 1 to 3 and the after-logging screen of `2026-11-30-game-loop-design.md`. It gives the rules for two steps of the territory-first plan (`docs/plan-2026-12-02-territory-first.md`, on branch `claude/identity-pass-64072c`): step 2 "Log from anywhere" and step 3 "The payoff". That plan owns the build order. This document does not add steps to it.

## Why

The 30 November design was written before the owner decided that territory is the game. It led the after-logging screen with XP, streak, quests and league rank, and put the wall last. It also let a send capture a wall up to a day late, which the owner's 2 December rule ("you capture in the gym") contradicts.

The owner settled the conflict on 2026-12-03: **a send logged after you leave still captures, if you were checked in that day and log it the same day.**

## Goals

1. A climber can log at the end of a session or after leaving, without losing the wall.
2. Every log ends on a screen that says what the send did to a wall, then what it paid.
3. Nobody captures a wall on a day they were not at the gym.

## Non-goals

- Streak, the global league, the feed, vouching, gyms as data, outdoor logging. They are later slices of `2026-12-03-one-game-design.md`.
- Any change to Divisions or its scoring.
- New art, or a redesign of You.
- The bracket map and game characters (step 4 of the plan).

## Anti-goals

- A log that ends on only a warning or a zero. Every log shows where the climber stands on the wall, their level and their rank.
- A rule a climber can only follow by keeping their phone out at the wall.
- A new term. This design uses the plan's words: wall, piece, send, XP, check-in.

## Constraints

- Hard rules in `CLAUDE.md` apply: no deploy, push, merge or remote D1 migration without the owner's yes; commit only when asked.
- VEKT is a browser app. It can only notice a climber at the gym while it is open there.
- Never drop the `data-*` attributes the Playwright suites assert on.
- Wall and piece names come from step 1 of the plan ("Comp Wall 15", "Arch 2"). Until that lands, the screens use today's names in the same places.

## Approaches

**A. Check-in per visit, same-day deadline (chosen by the owner).** The app records that you were at the gym today. Any send logged before midnight, gym time, captures. One rule covers logging at the wall, at the end of the session and from home that evening.

**B. Capture only while the phone is at the gym.** Simplest to explain, and today's behaviour. Rejected: the owner does not want climbers on their phones during a session, and a dropped signal at the wall costs a capture.

**C. Check-in with a next-day deadline (the 30 November design).** Kinder to someone who logs the next morning. Rejected: a wall could change hands the day after the weekly cutoff or after a strip, and "you capture in the gym" stops being true.

## The rules

### 1. Check-in *(owner: "One check-in per visit", 2026-11-30)*

- Whenever VEKT is open and the phone passes the existing gym check (`isGeoVerified`, 150 m), the worker records a check-in: one row per player, gym and gym-local day, with first-seen and last-seen times. A log sent with a passing position also records one.
- The row holds no coordinates. It is in the data export and is removed with the account.
- No extra tap. The app checks on open and on return to the foreground, at most once every few minutes.
- The map's app bar and the Log flow show one of three states:
  - "Checked in at {gym}"
  - "Not checked in" (location is allowed, but the phone is not at a gym)
  - "Location is off", with the one-line fix
- **Only while the gym is open.** A check-in is recorded during the gym's opening hours. Standing outside a closed gym records nothing.
- **What this asks of the climber:** open VEKT once while at the gym. A climber who never opens it there has no check-in, and that day's sends take no wall.

### 2. What a send is worth *(owner, 2026-12-03, except where marked)*

A send is **checked in** when the player has a check-in at that gym for the day of the send and logs it before midnight that day, gym time.

| | Checked in | Not checked in, or logged on a later day |
|---|---|---|
| Logbook | yes | yes |
| XP (level and Divisions) | as today, plus 15 for taking a piece and 30 for the last piece of a wall | as today |
| Walls, podiums, bounties | counts | never |

- **The Log flow asks when.** "Today" is the default. An earlier date is allowed, back to the existing 24-hour limit, and is always saved without a capture.
- **Everything lands when it is logged.** A send takes effect on the wall, and its XP lands, at the moment it is logged. Nothing reaches back into a closed week, a paid podium or a paid bounty. A send logged after the weekly cutoff counts in the next week, even if it was climbed before it. The plan's proposed cutoff is Wednesday at closing, so a Wednesday send logged from home that night is in the next week.
- **Repeats *(Claude's call)*.** Unchanged from today: a repeat of a climb pays no XP and does nothing for a wall. The 30 November design paid 3 XP for a repeat; that is dropped, because the XP would go into the total Divisions counts and could be farmed daily, against the owner's "no repeat spam". The plan's one comeback send per climb arrives with step 5 and is not part of this design.
- **No league cap for now *(Claude's call)*.** The 30 November design capped league XP from sends without a check-in at 100 a week. That needs a ledger change and touches Divisions, which the plan says to leave alone. Today's behaviour stays: every first send pays 10 XP that Divisions counts. The cost if this is wrong: someone can climb a division by logging from home. The cap returns with global Divisions, slice 3 of the umbrella design.

### 3. The log reasons under these rules

| Reason | Today | New |
|---|---|---|
| `unverified` | position at the tap is not at the gym | no check-in at that gym for that day |
| `outside_hours` | tapped while the gym is closed | retired for checked-in sends |
| `stale` | tap older than 24 hours | logged on a later day than the send; saved, no capture |
| `old_set`, `ungraded`, `held` | | unchanged |
| `set_ended_before_tap`, `rate_limited`, `unknown_climb` | rejected | unchanged |

## The screen after logging

It follows Light and Dark through the tokens. It leads with the wall, then the pay, and always has one way forward.

**A capture:**

```
   [ the piece on the map, turning your ink ]
   You took Arch 2 from Lena
   You hold 2 of the Arch's 4 pieces
   ─────────────────────────────
   +25 XP      Level 4  ▓▓▓▓▓▓░░  70 to Level 5
   4th in Bronze · 20 XP to move up
   [ See the map ]              [ Done ]
```

The first two lines change with what happened. Exactly one of these shows:

| What happened | Line |
|---|---|
| Took a piece | "You took Arch 2 from Lena" |
| Took the last piece of a wall | "The Arch is yours" |
| Still behind | "Arch 2: Lena leads by 2 sends" |
| Already held it | "You still hold Arch 2, now 3 sends ahead of Lena" |
| Open piece, first send | "You hold Arch 2. Nobody else has sent here yet" |
| No check-in, or an earlier date | "Saved. Walls need a check-in at the gym the same day." |
| A repeat | "You've sent this one. Arch 2: you lead Lena by 3 sends" |
| Old set, ungraded or held | today's wording for that reason, in the same place |

- The level row and the Divisions row always show. XP counts up when any was paid. A repeat shows the same rows with no "+", so the screen still says where the climber stands.
- The last three table rows are grey, not a warning colour, and sit where the wall line would be. The pay below them is unchanged.
- A batch of several sends shows one line per piece that changed hands, then one summed XP row. If no piece changed hands, it shows one line for the piece where the climber is closest to the lead.
- The scouting prompt for a new climb stays as it is today and sits below the Divisions row.
- "See the map" opens the map on that piece. "Done" returns to where the climber started.
- Saving, queued and failed states keep today's behaviour.

## What this leaves to the umbrella design

Global Divisions and its cap on sends without a check-in, streak, grade, level unlocks, the feed, vouching, video, gyms as data and outdoor logging are in `2026-12-03-one-game-design.md`, which also sets the build order. The owner put them back in scope on 2026-12-03. This document is slice 2 of that order. Later slices add rows to the after-logging screen below the Divisions row; they do not change the rows above it.

Dropped: the 30 November art track. The owner dropped Blender on 2026-11-30.

## Left to the builder

- Table and column names for check-ins.
- How the web app throttles the check-in call.
- How the piece on the map animates on the after-logging screen, within the existing map components.
- Exact copy beyond the lines quoted above, following DESIGN.md's voice rules.
