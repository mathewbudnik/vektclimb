# Territory first: plan (draft, 2026-12-02)

Status: draft from the owner interview on 2026-12-02. Nothing here is built. The rules below were proposed by Claude and confirmed by the owner the same day, except where marked open.

## Where it stands (2026-12-04)

Steps 1 to 4 are built, committed on `claude/identity-pass-64072c` and live on vektclimb.com. Not pushed.

- **Step 1, wall names:** `552c947`.
- **Step 2, Log from anywhere:** `227867d`. Log opens the map and asks where you climbed. The piece sheet lists your bracket, then harder climbs, then easier ones behind a fold.
- **Step 3, the payoff:** `845f0e1`. A sheet under the wall; the Individual map opens first. The game-loop session has since reworked this sheet on `claude/check-in-payoff`.
- **Step 4, one map, your bracket, with game characters:** `0abed98`, `266dfbc`. Twelve characters are switched on at Silver Street (names are placeholders). Their rules are in `apps/worker/src/characters.ts`.
- **Changed since this was written:** decision 6 below is out of date. A send logged after leaving does capture if the climber was checked in that day and logs before midnight (owner, 2026-12-03, `docs/superpowers/specs/2026-12-03-log-and-payoff-design.md` in the main checkout).
- **Step 5, built and committed 2026-12-04, not live** (the owner started it ahead of the playtest):
  - **The week ends Wednesday night** (Thursday 00:00 gym time), for Divisions and territory alike. Weeks before the change stay Monday to Monday; one bridge week runs Monday 30 November to Thursday 10 December 2026 (`weekOf` in `packages/engine/src/league.ts`).
  - **A capture lasts until the strip.** The fade is off by default and migration `0026_capture_until_strip.sql` clears it from each gym's saved config. That migration has not been applied to the live database.
  - **Game characters** now take back a piece its holder has left alone for 7 days, when one more send puts them strictly ahead. With two sends at most, a piece held with 200 points or more is safe from them. Claude's call; the owner can veto.
  - **Holding pays 10 XP per piece** at the weekly close (`xp_ledger` kind `hold`), before the Divisions groups are ranked. The week result says "Held 3 wall pieces +30". The older 40 XP hold bounty still exists beside it.
  - **Lost-wall report:** in Notifications, the newest loss of each piece says what it needs now ("2 more sends take it back") with a Take it back button that opens the piece. No new name was added.
  - **Comeback sends:** re-logging a climb 21 days or more after the first send counts for territory once, as a plain send, and never again. It pays no XP. The piece sheet does not yet point at eligible climbs, and the after-log wording still calls it a repeat (that wording belongs to the game-loop session).
  - **Left alone:** the You tab's weekly activity bars still run Monday to Monday (`routes/sessions.ts`).
- **Not done:** the playtest.

## Why this plan exists

An independent blind review (2026-12-02) compared the live app with three restyle mockups and then read every page of the app. Its verdict: the main problem is not styling. The core action is hidden, its reward is thin, and too many systems compete.

- No tab has a visible way to log a climb. You must open a wall first.
- The crew section sheet can show a holder with a lower score than the challenger and not explain why.
- Too many terms: XP, score, levels, tiers, divisions, sections, zones, ink, banners.
- About six button styles, nine "selected" styles and several sheet styles.
- Worth keeping: the wall drawings, "Granite is 2 sends from taking it", batch logging with hold colours, "26 XP to pass Bo", reactions and first ascents.

This matches the 2026-11-24 reset order (log a climb, tick moment, then profile and map). The identity pass skipped ahead of it.

## Decisions (owner, 2026-12-02)

1. **Territory is the game.** People compete with sends to capture walls. Everything else supports that or gets quieter.
2. **Individuals first.** Crews sit on top later.
3. **Divisions are secondary**, like Duolingo's leagues. Keep what is live, no more work for now.
4. **The helix leaves the centre of You.**
5. **Audience:** young adult climbers now, a pitch to Momentum later. Real use at Silver Street is the pitch.
6. **Late logs** save to your profile and earn XP but never capture territory. You capture in the gym.
7. **A capture lasts until the wall is stripped.** Holding pays weekly points.
8. **No repeat spam.** Re-sending a climb in the same session or week must not defend a wall.
9. **Losing a wall should feel like being raided:** competitive, not hateful. The 3D wall map and its animation carry this.
10. **Walls use the names climbers use**, with Plastic's zone number for each piece (see the table below).
11. **Not doing:** copying Kaya or Plastic users' names and sends into VEKT. Kaya is not called at all.

## Walls, pieces and the gym (owner, 2026-12-02)

Silver Street has six walls. Plastic's six areas match them:

| Wall | On the map | Pieces (Plastic zones) |
|---|---|---|
| Comp Wall | The big L, top left | Zones 13 to 18 |
| Geo | Top right | Zones 19 to 22 |
| Hummingbird | The T-bone in the middle | Zones 6 to 12 |
| The Pearl (the top out boulder) | Small round one above the Arch | Portside, Starboard |
| The Arch | Bottom right | Arch, Zones 1 to 3 |
| Wave Wall | Along the bottom | Zones 4, 5 |

- **A piece is named wall plus zone:** "Comp Wall 15", "Arch 2", "Pearl Portside". The number is Plastic's, so setters and climbers see the same one.
- **You capture pieces.** Hold every piece of a wall and you hold the wall.
- **Hold more pieces than anyone else in your bracket at the weekly cutoff and you hold Silver Street** that week, with a special reward (form open).
- **Rivals emerge from play:** the app names someone your rival once they keep taking your pieces.
- **The lost-piece screen leads with taking it back:** who took it and what you would need to send. No replay animation.
- **The Pearl is a beginner and kids' wall** (grades stop at V7). Proposed by Claude, not confirmed: no special reduced-points rule, because easier climbs already score less and the lower brackets should get a full-value home wall.
- **A limit on how many pieces one climber can hold ("flags")** is undecided. Revisit after the playtest.

## Rules (confirmed by the owner, 2026-12-02)

- **One map, your bracket.** Keep the four grade brackets in the engine, show a climber only their own. Rule in one sentence: send the most on a wall among climbers at your level and it is yours. A single open board was rejected: a V8 climber can send everything a V3 climber can.
- **Game characters, never hidden bots.** The owner does not want to deceive people. A handful of rivals per bracket with their own colours and habits (one camps the overhangs, one likes slab), openly marked as game characters. They hold walls at modest scores, take back neglected ones, and step aside as real climbers arrive. Their strength per wall can come from Plastic's anonymous send counts. Undisclosed fake members stay out: it would undermine the Momentum pitch.
- **The week ends before the Thursday strip.** Strips happen Thursday or Friday, dates are not known ahead, and the new set opens Thursday evening. Whoever holds a wall at the cutoff banks that week's hold points. Exact cutoff time is open (proposed: Wednesday at closing). If the wall is stripped, that holder banks the set. Walls older than about six weeks are flagged "could strip any Thursday".
- **The big fight is new-set day**, Thursday and Friday evening, when there are fresh climbs to send. With no repeats, a late-set fight has few moves.
- **One comeback send per climb.** After at least three weeks, re-sending a climb counts once, and never again after that. It gives old sets a late move and sends people back to climbs that are going untested.
- **Scouting stays after the log.** The first few climbers on a new climb get bonus XP for tagging its style. Later climbers log in one tap. Grades and hold colours already come from Plastic.
- **Vouching.** A friend in the gym can vouch for a send (scan a code) for a small bonus. Climbers call out lying about sends, so a named voucher carries real social weight even though it is not proof. Watch for the same pair vouching excessively. Built after the playtest, for scope.

## Build order

Each step is finished and checked in a browser at 390 px and desktop, Light and Dark, before the next starts.

**Before the playtest**

1. **Wall names.** The table above as a per-gym name table. Done when the map, sheets, Log and notifications all say "Comp Wall 15" and "the Hummingbird" instead of zones and sections.
2. **Log from anywhere.** A centre Log button in the tab bar: gym, wall, climb, with a visible Flash control. Late-log rule applied. Done when a climb can be logged from every tab in a few taps.
3. **The payoff.** After a log: the wall changes on the map, XP lands, distance to the next rank, what it did to the contest. Done when a first-time climber can say what their send did.
4. **One map, your bracket, with game characters.** Individual map leads; bracket switcher hidden by default; crew map behind it. Done when a solo climber can take a wall and lose one.

**Playtest:** five to ten Silver Street climbers, watched. Question to answer: can they log unaided and explain who holds a wall and why?

**After the playtest**

5. Capture until strip, Thursday cutoff, weekly hold points feeding Divisions, comeback sends, and the "you lost a wall" report with a take-it-back shortcut (name undecided).
6. Crew and You rebuilt around people and climbs; ink pickers to Settings.
7. One kit (one primary button, one secondary, one selected state, one sheet), applied to each screen as its flow is rebuilt.

## Stopped

- Four-tab restyle mockups.
- Background patterns behind text. The halftone stays on the map floor.
- New nouns. Any new term must replace an old one.
- The Kaya link page (remove).

## Parked

- Anti-style bonuses (reward a roof climber for sending slab). Also a pitch line for gyms.
- Steering climbers to untested climbs, as a setter-tool feature.
- Setters marking next week's strips.

## Open

- Exact weekly cutoff time.
- The reward for holding Silver Street.
- Whether the Pearl needs a reduced-points rule.
- Flag limit.
- Name for the lost-wall report.
- The two Divisions commits (`e010d75`, `4de37af`) are live but not on main.
