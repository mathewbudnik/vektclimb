# Crown the gym: one map, two crowns, and a destination to push into (design)

Owner conversation, 2026-12-05. Status: draft for the owner's approval.

## Why

The owner: much of the app "lacks the idea of a goal or a destination for the player". Climbers can't see what their helix could become, what the walls would look like if they held all of them, or what the end goal is.

Apps that make people push do it with a few devices: they show the finished thing early, keep the next step close and countable, give a ladder with visible rungs, put something at risk, and restart on a clock. VEKT already has the near steps ("2 sends to take", the league rule line, loss replays). What it lacks is the destination.

**Owner decisions in this conversation:**
1. **Two finish lines.** On the map, crown the gym. On You, complete your helix.
2. **Wall capture is the hook.** The game catches players with taking walls, then opens up from there. Every other system grows out of capture.
3. **Don't divide climbers.** Everyone shares one map and races for one crown, balanced so a newer climber has a real chance.
4. **Two ways to win: strength and effort.** Walls go to whoever scores the most points relative to their own grade. Separately, a Regular title goes to whoever turns up the most. Both lead up to a gym-wide crown.

## Goals

- A new climber's first session has one clear goal: take a wall.
- Every climber can see the finished state: the map wholly in their ink, and a full helix.
- Every climber always has a countable next step towards a crown, like "4 sends to the crown".
- A V2 climber and a V8 climber play on the same map, and both can win something.

## Non-goals

- Changing how V grade or level are calculated.
- Changing Divisions. They rank by XP, not territory, and stay as they are.
- New art. Previews use existing inks and the existing helix; placeholders follow the 2026-11-24 reset.

## Anti-goals

- **A crown only strong climbers can win.** If the same V8 holds it every week, this has failed.
- **A crown nobody can see moving.** If the crown race doesn't change during a normal week, it is decoration.
- **Another screen.** The crown lives on the map, the wall sheet and You, not in a new tab.
- **Farming.** Repeating easy climbs must not buy walls or titles.

## Approaches

| | What it is | Trade-off |
|---|---|---|
| **A. One holder per wall, grade-relative points** *(picked)* | The four tier holders on each wall merge into one. The existing relative points decide who holds it. | Your hard counts as much as anyone's hard. It's a large engine and data change (tiers run through about 80 files). |
| **B. Effort title, like Strava's Local Legend** *(picked, alongside A)* | "Regular at Comp Wall" goes to whoever logs on the wall on the most separate days during the wall's current set, at any grade. It is already designed in the 2026-11-28 territory spec, §6. | Anyone can win it by showing up. On its own it ignores difficulty, which is why it sits beside A instead of replacing it. |
| C. Keep tier maps, crown per tier | Each tier has its own map and crown. | Rejected: the owner doesn't want climbers divided. |
| D. Gym-wide seasons on a fixed calendar | Every four weeks, the whole gym crowns someone. | Rejected: walls reset one at a time, so a fixed calendar fights the gym's real rhythm. |

## The rules

### 1. One holder per wall
- Each wall has one holder (plus contested), not one per tier.
- **Points don't change.** A send is scored against the climber's own placed tier (`packages/engine/src/points.ts`, gym config `points`):
  - at your tier: 100
  - flash: 120
  - above your tier: 130
  - below your tier: 25, counting at most 2 per wall
  - When a wall has nothing at your tier, the hardest tier below it counts as your tier (stand-in tiers).
- **Tier still exists, but only inside scoring.** It is placed from your sends (`placeTier`), so nobody can choose a lower one. The map stops filtering by it.
- **Natural balance** *(Claude's note)*: a wall full of easy climbs gives newer climbers more at-tier climbs to send, and a wall of hard climbs favours strong climbers. Setters already spread grades, so the map spreads too.

### 2. Regular titles (effort)
- They work as in the territory spec, §6, but over the wall's current set instead of 90 days *(owner, 2026-12-05)*: most separate session-days logging on that wall since its last reset, at any grade. Ties go to whoever got there first. The title restarts at every reset, like the crown.
- It is a live title, shown on your name and on the wall sheet.

### 3. The gym crown (strength)
- **Gym crown:** whoever holds the most walls in the gym right now. It's live and can change hands on any send. Ties go to whoever reached the count first.
- **Gym regular:** whoever holds the most Regular titles. This is the effort crown *(Claude's call: it gives effort its own top title, so the gym has two crowns, not one)*.
- **Clean sweep:** a permanent record line when one climber holds every wall at once. It is rare on purpose.
- **Held to the reset:** as in the territory spec, §3, with the tier dropped. "Held Comp Wall to the reset · Nov 2026", and the titles Keeper, Warden and Landlord at 5, 10 and 25.
- **Your record counts crowns:** days you wore the gym crown, walls held to a reset, and clean sweeps.

### 4. Showing the finish line
- **On the map, a crown line** sits under the gym name: "Crown: Lena · 9 walls. You: 6 walls · 4 sends to the crown." It is tappable.
  - "Sends to the crown" adds up the fewest sends that would take enough walls from their holders to pass the crown holder's count, using `sendsToTake` per wall.
  - If you wear the crown, the line reads "You wear the crown · Lena is 2 walls behind".
- **Domination preview.** Press and hold the crown line: the whole map washes in your ink for a moment, then settles back to the real state. Walls you hold stay solid and the rest fade, so the gap is visible.
- **Regular line** on the wall sheet: "Regular: Sam · 11 days. You: 4 days".
- **Helix outline on You.** Behind your DNA, a faint outline shows the full helix: every skill at your top grade. Your real cables fill it. Tapping the outline gives the same next step as a skill: "Crimp: 2 of 3 sends to V5".

### 5. A taste of the end game *(owner, 2026-12-05: "give the player a taste of the goal")*

A climber tastes the end game three ways: they **see** it, they **see someone have it**, and they **feel a small version** of it early.

**See it**
- The domination preview and the helix outline from §4.

**See someone have it**
- **Tap the crown holder's name.** You see the map as they hold it, in their ink, and their DNA. It's read-only, follows the same privacy rules as the DNA (Climber DNA spec §5), and lives on the existing profile route.
- **A crown mark on held walls.** Every wall the crown holder holds carries a small crown on its badge, so a crowned map looks different from an ordinary one. Phosphor duotone is the placeholder.
- **A crown-change replay.** When the gym crown changes hands, everyone at that gym sees a short map replay the next time they open the app: "Sam took the crown from Lena". It reuses "Since your last visit" (`SinceLastVisit.tsx`) with one new event type, and it plays first.

**Feel a small version**
- **First-open replay.** On a climber's first open at a gym, a replay of about 5 seconds shows the gym's past week: walls flipping between climbers, and the crown changing hands if it did. It ends on "Your turn: take a wall". It reuses the replay player. Reduced motion shows a static list.
- **Starter walls** *(owner, 2026-12-05: marked starter walls "get them into the flow of the game")*:
  - The openly marked game characters (`apps/worker/src/characters.ts`) hold a few walls at a score one send beats.
  - A climber who has never captured always has at least one starter wall within reach: a wall with a climb at or below their placed tier, or at the gym's easiest grades before placement.
  - Characters keep their existing rules: always labelled, never paid, never ranked, and at most 2 sends per wall. They also step aside on walls where real climbers are active. Starter walls are the one exception: a quiet starter wall stays with the characters while any new climber needs one.
  - **Characters never count toward the gym crown or Regular titles.** A wall taken from a character is a real capture and counts for the taker.
  - *(Claude's call)* A character retakes a starter wall no sooner than its existing 20-hour pause, so a newcomer's first wall survives their session.
- **First-capture celebration.** A climber's first capture plays the crown celebration at a smaller scale, with the line "Your first wall. The crown is 9 walls away." The first thing a climber wins shows them the size of the last thing.

### 6. Hook first, then open up
*(Claude's proposal for the owner's "hook with capture, then expand")*
- **First session:** the first-open replay, then the map with one goal, "Take your first wall", with the nearest starter wall highlighted.
- **The crown line shows from the first session** *(Claude's call, following "give them a taste")*. Before the first capture it reads "Crown: Lena · 9 walls. You: take your first wall".
- **After the first capture:** the after-log screen shows the wall taken and the next one in reach.
- **After a wall is lost or a first reset:** loss replays and "Held to the reset" lines start showing. A climber learns what's at risk by experiencing it.
- Divisions, the helix and level unlocks stay reachable from day one. They are never locked, but they aren't pushed at a climber until after the first capture.

## Changeover

- On release, each wall's single holder is recomputed from the live set's ascents with the new rule. Old per-tier holders are not carried over.
- Past "held to the reset" lines and history keep their tier label as written.
- Game characters change from holding pieces per tier (`MAX_PIECES` per tier, stepping aside by tier) to holding walls, with the starter-wall rule in §5.
- The Crew Map reads per-wall holders (`crewMap.ts` currently keys by `wall:tier`) and changes with it.
- This reverses two earlier decisions, which this spec replaces:
  - "One map showing only your grade bracket" (owner, 2026-12-02).
  - The per-tier pieces in the tier-brackets spec (2026-11-25).

## Build order

1. **One holder per wall:** engine, D1 migration, map and wall sheet. Tests show a V2 and a V8 competing on one wall, plus the warm-up cap.
2. **Crown line and sends to the crown,** on the map.
3. **Held to the reset and the crown record.** This is built from `bank_events`, since `sets/lifecycle.ts` already banks per holder at each reset.
4. **Regular titles and the gym regular.**
5. **Domination preview** on the map.
6. **First session:** starter walls (characters change from per-tier to per-wall), the first-open replay, the first-capture celebration and the opening-up order.
7. **Crown marks, crown-change replay and viewing the crown holder's map.**
8. **Helix outline** on You. This waits for the Feed branch, which also edits You.

Each step is one branch and one PR, checked on a phone and on a desktop with screenshots.


## Left to the builder

- The exact sends-to-the-crown calculation when several routes to the crown cost the same.
- Table and column names for the crown record and Regular titles.
- Animation timing for the domination preview, within the motion rules in DESIGN.md.
