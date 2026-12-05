# One game: how territory, grades, levels, Divisions, streaks and the feed fit together (design)

**Date:** 2026-12-03. **Status:** approved by the owner 2026-12-03. **Branch base:** `multi-gym`.

This is the umbrella design. It fixes how VEKT's systems share one currency and one log, and the order they are built in. Each build slice gets its own plan. Slice 2 already has its detailed design: `2026-12-03-log-and-payoff-design.md`.

It sits beside the territory-first plan (`docs/plan-2026-12-02-territory-first.md`, on branch `claude/identity-pass-64072c`). That plan's territory rules stand. This design adds what the owner asked for on 2026-12-03 and gives one build order for both.

## Why

The blind review on 2026-12-02 found too many systems competing, each with its own number and its own words. The owner's answer on 2026-12-03 was not to cut systems but to make them cohere:

- Territory is the primary part of the game.
- The app must still create competition and visible progress: grades, Divisions, streaks, in the Duolingo manner.
- It should work like Strava: sessions are posted, and the climber is rewarded for it.
- The more a climber does (plays, competes, records, gets friends to confirm a send), the more they are rewarded.
- It must be built for any number of gyms.

## Goals

1. One currency. Everything a climber does pays XP from one table. No system has its own points.
2. Each system answers a different question, so no two compete for the same job.
3. Territory is the best-paid thing a climber can do: a send that takes a piece pays more than double one that does not.
4. A climber is rewarded more for each further thing they do: log, show up, bring a friend, record.
5. Adding a gym is a data change.

## Non-goals

- Quests as a new system. Bounties already are the app's quests, and they sit on walls (Claude's call, see "Rules").
- Daily streaks. Streaks are weekly.
- Selling anything. Every unlock is earned and free.
- Comments on posts, direct messages, or a public discover page.
- New art. Unlocks start with things made from the colour tokens.

## Anti-goals

- A number on screen that feeds nothing else.
- A Divisions rank that rewards phone use over climbing.
- A feed that is empty, or that a climber has to work to fill.
- A term that means the same as an existing one.
- A design that names Silver Street, Memorial City or Katy.

## Constraints

- Hard rules in `CLAUDE.md` apply: no deploy, push, merge or remote D1 migration without the owner's yes; commit only when asked.
- The audience is 18+.
- Anything sold must be human-made art; nothing in this design is sold.
- VEKT is a browser app. Camera and QR scanning must work in a mobile browser.
- What exists today: sessions derived from ascents at every gym (`/api/me/sessions`), reactions on ascents, crews, blocks, reports and moderation holds, a level computed in `me.ts`, per-gym Divisions, bounties and podiums. There is no follow list, no feed, no video and no vouching.

## Approaches

**A. One currency, one log, systems as views of it (chosen).** Every action is a row in the XP ledger. Divisions, level and the feed read the same ledger and the same sessions. Built in slices, each usable on its own.

**B. Territory only until the playtest, everything else after.** What Claude proposed earlier on 2026-12-03. The owner rejected it: multi-gym and the gamified layer are part of what the product is.

**C. Each system with its own score** (territory points, league points, social points). This is roughly what exists and what the review found incoherent.

## The systems

| System | The question it answers | Scope | Fed by |
|---|---|---|---|
| Territory | What did my send just do, here? | One gym, now | Checked-in sends |
| Divisions | How did my week go against other climbers? | Every gym, one week | XP earned this week |
| Level | How much have I played? | Lifetime | All XP |
| Grade | How hard do I climb? | Lifetime | Hardest checked-in send |
| Streak | Am I showing up? | Weeks in a row | Sessions |
| Feed | Who saw it? | People who follow me, and my crew | Sessions |

## Rules

### 1. One XP table *(owner: one currency that feeds Divisions and level; values are Claude's proposal)*

| Action | XP | Notes |
|---|---|---|
| First send of a climb | 10 | as today |
| Take a piece | +15 | new, slice 2 |
| Take the last piece of a wall | +30 | new, slice 2 |
| Hold a piece at the weekly cutoff | 10 per piece | arrives with the plan's step 5 |
| Bounty, podium, scouting | as today | |
| Three sessions in a week | 50, once a week | new |
| First send of a new grade | 100 | new; see rule 2 for which grades count |
| A friend vouches for a send | 5 to each | new; capped, see rule 6 |
| Video added to a session | 5, once per session | new |

- **A worked week.** Two sessions, twelve first sends, four pieces taken and held: 120 XP for sends, 60 for taking, 40 for holding. Territory is 100 of 220. A third session adds 50.
- **Climbing pays most.** Vouching and video together, including XP earned as a witness, are capped at 30 XP a day per climber, so Divisions cannot be climbed from the phone.
- **Sends without a check-in pay at most 100 XP a week in total**, to level and Divisions alike. This covers late logs, logs from home and outdoor climbs (10 XP each). One cap on what is paid means the ledger needs no second total. It matters more now that the league is global and XP buys unlocks.
- **Repeats pay nothing**, as in the log-and-payoff design.

### 2. Grade *(owner, 2026-12-03)*

- A climber's grade is the hardest grade they have sent with a check-in, at any gym. It shows next to their name everywhere: map, Divisions rows, feed, You.
- The first send of a new grade is the largest personal moment in the app: a full-screen celebration, 100 XP, and a pinned post in the feed.
- **Which grades count *(Claude's call)*.** A climber's starting grade is the hardest they send in their first four sessions. The celebration and the 100 XP are paid once per grade, only for grades above the starting grade. A new account working up from V0 on day one is not paid for each step.
- You shows a grade pyramid: sends per grade, lifetime, every gym.
- The bracket a climber fights for walls in keeps today's rule (the grade they send consistently), not the badge grade. One hard send does not move someone up a bracket.
- Sends without a check-in appear in the logbook and the pyramid, marked, and do not set the badge.

### 3. Level and unlocks *(owner, 2026-12-03; schedule is Claude's proposal)*

- Level rises with lifetime XP and never falls.
- Each level reached can unlock something the climber keeps. Unlocks are cosmetic, earned, and never sold.
- **What unlocks first *(Claude's call)*:** things other climbers see, made from the existing colour tokens and needing no new artwork:
  - the pattern on their ink where they hold a piece
  - the animation when they take a piece
  - a frame around their avatar in the feed and Divisions
  - app themes beyond Light and Dark
  Avatars and other drawn rewards join the list when the art phase produces them.
- **Ink colour is not an unlock.** Climbers already pick their ink freely (`InkPicker.tsx`, `players.ink`). That stays, so nothing is taken away and two holders are still told apart by colour.
- **Pacing *(Claude's proposal, 2026-12-03)*.** Today's curve is `level = floor(sqrt(xp / 100)) + 1`. It scales, but it never stops getting slower: level 10 needs 8,100 XP and level 200 about 3.96 million. The new curve scales early and then holds steady:
  - Level 2 is reached in the first session (50 XP).
  - Each level to 10 costs 50 XP more than the one before (50, 100, 150 and so on).
  - From level 10 on, every level costs 500 XP, which is about two weeks for a climber with two sessions a week.
  - So: level 5 in about two weeks, level 10 in about nine, level 30 in about a year, level 50 in about two.
  - Larger unlocks sit at levels 5, 10, 25 and 50. There is an unlock at every level to 10, then every fifth level.
- The after-logging screen and You show the next unlock by name once slice 7 lands: "70 XP to Level 5: Halftone pattern". Before that they show the level and the XP to the next one.
- The owner's "level 200" milestone stays possible as a long-run target once the curve is set; the first release defines unlocks to level 50.

### 4. Divisions, global *(owner, 2026-11-27, 2026-11-30, 2026-12-03)*

- One weekly league for everyone, across gyms. `league_members` drops `gym_id` from its key. Existing rows become the first weeks of the global league.
- Score is the week's Divisions-flagged XP from every gym.
- The league has its own timezone setting (America/Chicago to start).
- At week open, every player who logged in the last two weeks is placed in a group and shows with 0 until they log. Rows show for everyone, including zeros.
- Each row shows the climber's grade and home gym.
- **One week.** The Divisions week and the territory week share a cutoff, so there is one "week" in the app. Slice 3 keeps today's Monday close. Slice 6 moves both to the cutoff the plan sets before the Thursday strip.

### 5. Streak *(owner asked for streaks, 2026-12-03; form from the rewards spec, 2026-11-23)*

- Counted in weeks: consecutive weeks with at least one logged session, anywhere.
- Three sessions in a week pays 50 XP once.
- Derived from sessions; nothing new is stored.
- **No separate quests *(Claude's call)*.** Bounties already give a climber a named target with a reward, and they sit on walls. Adding quests would add a second system and a new word for the same job.

### 6. Proof, as a ladder *(owner: check-in 2026-11-30; friends confirming a send by QR, and recording, 2026-12-03)*

Each step adds to the one before.

| Step | What the climber does | What it gives |
|---|---|---|
| Logged | logs a send | logbook, XP |
| Checked in | opened VEKT at the gym that day, logged the same day | can take walls; sets the grade badge |
| Vouched | a friend scans their code | 5 XP each; a "witnessed" mark on the send |
| Recorded | adds video to the session | 5 XP; the post leads in followers' feeds |

- **Vouching.** The after-logging screen and the session page offer "Get a witness", which shows a QR code for that session. A friend scans it with their phone's camera, which opens VEKT; they pick which of the session's sends they saw and confirm.
  - The witness must be signed in and checked in at the same gym on the same day.
  - A code is valid until midnight, gym time.
  - A climber is paid for at most five vouched sends a day, and for at most three from the same witness in a week. Further vouches still mark the send but pay nothing.
  - A vouch does not change whether a send takes a wall. The check-in decides that.
- **Video.** One video per session to start, with a size limit, uploaded to the app's own storage. Reports and moderation holds apply to it as they do to names today. Storage cost and the size limit are open (see "Open").

### 7. The feed *(owner: automatic, with the option to keep a session private, 2026-12-03)*

- Every logged session becomes one post without the climber doing anything: gym, pieces taken, grades sent, flashes, any video, witnessed marks.
- The log flow has one switch, "Keep this session private". A private session still pays XP and still takes walls; it is left out of the feed. Territory is public either way: the climber's name still shows on pieces they hold, on wall sheets and in a lost-piece notice. The switch says so: "Hidden from the feed. Walls you take still show your name."
- A session can be made private or public afterwards from its page.
- **Who sees it *(Claude's call)*.** Following is one-way, as on Strava: a climber follows someone and sees their public sessions. Crew members follow each other automatically. Blocks apply.
- The existing four reactions apply to a post. No comments in this design.
- **The feed is never empty *(Claude's call)*.** With nobody followed, it shows recent public sessions at the climber's home gym, and suggests the climbers they share walls with.
- **Where it lives *(Claude's call)*.** The Crew tab becomes the Feed tab. The crew is a filter and a header inside it. This replaces a word and adds none.

### 8. Gyms as data, and other places *(owner, 2026-11-30)*

- The fixed list in `packages/shared/src/gyms.ts` moves into the `gyms` table. The web app reads the list from the API. Adding a gym is: insert the row, run the Plastic snapshot, seed the traced pads.
- Logbook, grade, level, streak and Divisions are global. Territory, podiums and bounties are per gym.
- Outdoor climbs and gyms VEKT has not mapped: a short flow with place, discipline, grade, sent or flashed, and date. These never have a check-in, so they pay capped Divisions XP, appear marked in the pyramid, and take no walls.

## The screens

### After logging

As in `2026-12-03-log-and-payoff-design.md`, with three additions below the Divisions row:

```
   You took Arch 2 from Lena
   You hold 2 of the Arch's 4 pieces
   ─────────────────────────────
   +25 XP      Level 4  ▓▓▓▓▓▓░░  70 XP to Level 5: Halftone pattern
   4th in Bronze · 20 XP to move up
   Week 3 of your streak · 2 of 3 sessions
   [ Get a witness ]   [ Add video ]
   Posted to your feed · Make private
   [ See the map ]              [ Done ]
```

### You

Top to bottom:

```
   [ avatar in its frame ]  Mat · V5 climber
   Level 4 ▓▓▓▓▓▓░░  next: Halftone          Week streak 3
   Holding 5 pieces at Silver Street
   ── Grade pyramid ──
   V5 ▓            1
   V4 ▓▓▓▓         6
   V3 ▓▓▓▓▓▓▓▓▓   14
   ── Sessions ──  every place, newest first
   ── Unlocks ──   earned and next
```

The helix is not the centre of this screen (owner, 2026-12-02).

### Feed

```
   [ Following | Crew | This gym ]
   Lena · V6 climber · Silver Street · 2h
   Took Comp Wall 15 and Geo 20 · 7 sends · flashed a V5
   [ video ]                       witnessed by Sam
   [ four reactions ]
```

### Divisions

The existing screen, with the group now global, a grade and home gym on each row, and zeros shown. No other redesign.

## Build order

One sequence for this design and the territory-first plan. Each slice is finished and checked in a browser at 390 px and desktop, Light and Dark, with screenshots, before the next starts.

1. **Wall names** (plan step 1).
2. **Log from anywhere, check-in, the payoff, and the XP for taking a piece or a wall** (plan steps 2 and 3; `2026-12-03-log-and-payoff-design.md`).
3. **Gyms as data, global logbook, global Divisions, and the weekly cap on sends without a check-in** (rules 1, 4 and 8, without outdoor).
4. **You: grade, pyramid, level on the retuned curve, streak** (rules 2, 3 and 5).
5. **One map, your bracket, with game characters** (plan step 4).

   *Claude recommends the watched playtest here. The owner has not agreed where it sits.*

6. **Capture until strip, weekly cutoff, hold points** (plan step 5).
7. **Unlocks:** inks, patterns, frames, themes, and the screen that lists them.
8. **Feed:** automatic session posts, private switch, following.
9. **Vouching.**
10. **Video.**
11. **Outdoor and unmapped gyms.**

**Who builds what:** plans and the final review of each slice run on Fable. Tasks that touch several files run on Sonnet. Tasks whose plan gives the exact code run on Haiku.

## New words, and what each replaces

The plan says a new term must replace an old one. This design adds six and removes three. That is a net gain of three, which the owner should accept or cut.

| New | Replaces |
|---|---|
| Feed (tab) | Crew (tab) |
| Check-in | "verified" and "unverified" |
| Grade (the badge) | "tier" on climber-facing screens |
| Follow | nothing |
| Witness | nothing |
| Unlock | nothing |

## Open

- Where the playtest sits in the build order.
- Video: storage cost, size and length limits, and whether a link to an existing video is enough for a first version.
- The exact level curve and the list of unlocks to level 50. Claude will propose both in the plan for slice 7.
- The XP values in rule 1. They are proposals to tune once real weeks have been played.
- The open items in the territory-first plan (cutoff time, the reward for holding a gym, piece limit).

## Left to the builder

- Table and column names for follows, vouches, session privacy, video and unlocks.
- How a session, which is derived from ascents today, carries a privacy setting and a video.
- How the QR code is signed so it cannot be forged or reused after midnight.
- How the global week close gathers podiums from every gym.
- Exact copy beyond the lines quoted above, following DESIGN.md's voice rules.
