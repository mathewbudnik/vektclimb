# Territory: Tonight, and the hooks around it (design, 2026-11-28)

Status: draft for the owner. It builds on `2026-11-27-territory-two-maps-design.md` (the two-maps design) and assumes its rules: the set is the clock, the new meaning of contested, crew sections, and no pooling.

## Why

The owner wants territory to feel rewarding and captivating, not passive.

Their answer to "what should a regular be thinking walking into Silver Street on a Tuesday evening?" was: **"which walls they can take tonight."**

This design puts that question at the centre. Everything VEKT already has (bounties, loss alerts, contested, new sets, resets, crews) becomes a reason a wall is worth going for tonight. A few new hooks give the wins and losses somewhere to live afterwards.

## Owner decisions (27–28 Nov)

1. **The map lights up** the walls you can take, and the full list is one tap away.
2. **Permanent mark at reset:** hold a wall until its set is reset and you keep a mark on your record. The wording is **"Held Zone 8 to the reset"**.
3. **The rest of the proposal is accepted as it stands:**
   - crew banners on held section floors;
   - a named rival crew;
   - loss alerts that open on the wall, lit up;
   - personal history (a heat map and "Regular" titles);
   - the week rhythm.

## Goals

- **Opening the map answers "what can I take tonight?" in one look.** No tap and no reading needed.
- **"1 send" is true.** It's worked out from real gaps, real unclimbed climbs and real point values, never guessed.
- **Every existing territory event feeds Tonight.** Contested, bounties, new sets, resets and losses each show up as a reason to go for a wall, not as a separate screen.
- **A twice-a-week climber always has something in reach** on most nights.
- **Wins and losses leave a trace:** a mark, a banner or a heat map, so the game builds a history.

## Non-goals

- The crew bounty and dynasty titles (rules spec §6).
- The shareable crew time-lapse and clips on walls (bounties spec steps 4–5).
- New art. Phosphor and Direction-A placeholders are used until the art phase.
- The TV.

## Anti-goals

- **Tonight nagging or shaming.** No "you're falling behind", and no streak guilt.
- **A wall shown as "1 send"** when no climb you haven't done could take it.
- **New marks crowding the map.** Tonight adds exactly one mark, the chip.
- **Rewards that touch territory.** The rewards catalogue rule stands: marks, banners and titles never add points.
- **Random rewards** (catalogue rule).

## Approaches (how this lands)

| | Approach | Trade-off | Picked |
|---|---|---|---|
| A | **A separate design that builds on two-maps** | Each ships and is reviewed on its own. Tonight can't land before two-maps | **Yes** (Claude's call, owner handed over the how) |
| B | Fold everything into the two-maps design | One doc, but a very large single build and review | No |
| C | Ship Tonight on today's rules first | Faster, but Tonight would compute "sends to take" against the pooling rule that two-maps removes, and need redoing | No |

## 1. Tonight

### What "in reach" means

**For a wall, on your band's Individual Map:**
- **Sends to take** is the smallest number of climbs on the wall's current set that you haven't ticked whose points, summed, strictly beat the holder's live score minus your own. Strictly, because ties stay with the holder.
- **Each candidate climb** scores what it would score you: 100 at your band, 130 if harder, 25 if easier (at most 2 easier per wall per set), and stand-in climbs as your band.
  - The count uses 100, not the 120 a flash would score, so "1 send" never depends on flashing. *Claude's call.*
- **The wall is in reach** when sends to take ≤ 3 (gym config field `tonightMaxSends: 3`). An open wall with any climb you haven't ticked counts as 1.
- **A wall you hold** isn't listed as "take". If you're contested on it, it appears as **"Defend"** (see the order below).

**For a section, on the Crew Map:**
- **Sends to tip** is how many at-band sends by *you* would make your crew's adjusted score strictly beat the holder's, using the two-pass scoring from the two-maps design.
- **The section is in reach** at ≤ 3.

All of this is computed on the phone from data the map already loads, like the take line is today. It updates after every log, including offline. It reuses and generalises `apps/web/src/log/takeLine.ts`.

### How the map lights up

- **In reach:** full ink, plus a small chip on the wall with the sends it takes: ① ② ③.
  - The chip goes on the wall's label anchor.
  - On the Crew Map it goes on the section badge.
- **Out of reach:** washed back to about 30%, using the same wash the map uses when a wall is selected. It stays tappable.
- **Contested walls in reach** keep their swords badge, and the chip sits beside it.
- **Last chance:** a wall whose set is due to be reset this week shows the chip with "last week" instead of a number, when you hold it or it's in reach.
  - "Due" comes from the gym's reset schedule when Plastic gives one. Otherwise it's the oldest set in the gym's turnover order (gym config).
- **A header line** above the map: "3 walls in reach tonight", plus a **Tonight** button.
- **Signed out, or nothing in reach:** no wash and no chips. The header says "Nothing in reach at Core tonight. Fresh set Monday." when that's true.

### The Tonight list (one tap)

The list groups rows in this order, and within each group fewest sends comes first:

1. **Defend:** walls you hold that are contested. "Ada is 40 behind you on Zone 8."
2. **Take back:** walls you lost since your last session.
3. **Last chance:** walls whose set is due to be reset this week.
4. **In reach:** everything else at 3 sends or fewer.

Each row:
- names the wall, the sends it takes and the holder ("Ada leads by 60");
- names the climbs that do it ("V3 Green or V4 Orange");
- adds any reason tags: ⚔ contested, bounty +XP, "FA still unnamed", "fresh since Monday".

At the foot, the crew line: "Low Tide is 140 from taking Zones 6–12: 2 of your sends tips it."

**Tapping a row** frames that wall on the map and opens its sheet, with the climbs that take it moved to the top of the climb list.

**At the gym or at home:** Tonight shows the same thing either way.
- At home, the button reads **"Next session"** and the header reads "3 walls in reach next session". Planning before you go is part of the pull.
- The existing location check still decides whether a log counts. *Claude's call; the owner didn't pick.*

## 2. Loss alerts that open on the wall

This is step 3 of the bounties design, made specific:
- **When:** a wall you held flips to someone else, or a section your crew held flips to another crew.
- **What it says:** "Ada took Zone 8" or "Granite took Arch".
- **Where:** in the inbox, and as a push when push is on. The push work (`9eb1357`) already handles opening a taken wall's sheet.
- **One push per climber per day for losses,** batched: "Ada took Zone 8 and Portside". This sits inside the existing quiet hours.
- **Opening it** goes to the Individual Map (or the Crew Map for a section), lit for Tonight, with that wall selected and listed under "Take back".

## 3. "Held to the reset"

When a set is reset, the climber holding the wall on each band at that moment earns a permanent record line: **"Held Zone 8 to the reset · Core · Nov 2026"**.
- It's built from the existing bank events for that set.
- It shows in your profile record and as one line in the set recap.
- A climber who earns it 5, 10 and 25 times gets the titles "Keeper", "Warden" and "Landlord". *Claude's call for the names; the voice spec applies.*

## 4. Crew banners on held sections

- **A crew picks a banner** in Crew: one of the crew banner themes from the v2 crew mockup (`docs/screenshots/v2-mockups/crew-screen-roster.png`), stored as `crews.banner`.
- **On the Crew Map,** a held section's floor prints the holding crew's banner pattern in their ink, instead of a flat tint.
- **The crew's ink** stays the meaning: the pattern is texture, the colour is who.
- **A contested section** blends the two crews' inks, with no pattern.
- **Banners are earned or picked, never sold.** New banner art follows the art plan's rules.

## 5. The rival crew

- **For each set cycle** (a rolling 8 weeks, gym config `rivalWindowDays: 56`), your crew's rival is the crew it has swapped sections with most often, in either direction. Ties go to the most recent swap.
- **Where it shows:**
  - "Rival: Granite" on the Crew screen;
  - Granite's moves rank first in loss alerts and the crew feed;
  - on the Crew Map, Granite's sections get the crew's name in their badge line.
- **No rival** until the crew has had at least 2 swaps in the window.

## 6. Personal history

- **Heat map.** On the You tab, the Silver Street map in one ink, each wall shaded by how many days you've held it, across every set and band.
  - Built from `layer_events`.
  - It's read-only and turns like the main map. *Builder can simplify to a top-down view if turning is costly.*
- **Regular title per wall:** "Regular at Zone 8". It goes to the climber with the most separate session-days logging on that wall over the last 90 days, at any grade.
  - One holder per wall per gym; ties go to whoever got there first.
  - It's a live title: it shows on your name while you hold it, and moves to the next climber when they pass you.
  - It's modelled on Strava's Local Legend, and rewards showing up, not climbing hard.

## 7. The week rhythm

There's nothing new to build here. This is the order the existing pieces are tuned to, so the copy and notifications line up:
- **Monday** (gym's time zone): the week's bounties open. The reset wall's new set opens, which is a land rush: FA naming and Scout & Lock.
- **Midweek:** Tonight is how you play.
- **Sunday:** section podiums and the league close, and the week result shows.

Push copy and the week result may refer to this rhythm ("Fresh set Monday").

## Map signal count

Tonight adds one mark, the chip, and reuses the wash. The two-maps table goes from 6 to 7 signals on the Individual Map and from 5 to 6 on the Crew Map. The key gets one line: "① – ③: sends it takes you. Faded walls are out of reach tonight."

## Changeover

- `crews.banner` is a nullable column, alongside the two-maps design's `crews.ink`. Both go in one migration with the next free number.
- Regular titles and the reset marks are computed from existing tables. Reset marks can be backfilled from `bank_events`, which the owner may want for the pilot's history.

## Order

1. Two-maps design (rules, then both maps).
2. Tonight: chips, the wash, the list.
3. Loss alerts on the wall.
4. Held to the reset.
5. Crew banners and the rival crew.
6. Heat map and Regular titles.

## Settled after the builder check (Claude's calls)

1. **Data for the sums.** The public `/state` payload only carries the top 5 standings. So Tonight gets a signed-in endpoint, `GET /api/gyms/:slug/tonight`, that returns:
   - your live points on every wall layer at your band;
   - the ids of the climbs you've ticked on current sets;
   - your crew's id.

   The phone caches it. After a log it adds your own new points and ticks locally, so the offline recompute still works.

   Crew section scores (raw and adjusted, per crew) are public and come with the Crew Map payload from the two-maps design.
2. **What counts as ticked:** any ascent of yours on that climb that counts for territory, including imported ticks once they're ascents.
   - **Candidates:** climbs on the wall's current set with no `removed_at`. Stand-in climbs count and score as your band.
   - **Caps** apply per set, as in the engine.
   - **Grades** come from the climb list in the gym payload.
3. **"Since your last session"** means since your last ascent at this gym, on an earlier day in the gym's time zone. "Take back" is the `layer_events` rows of type `lost` for you after that point.
4. **"Due to be reset":** Plastic gives no schedule.
   - The wall due next is the one with the oldest current set by `startedAt`, among walls on the gym's usual turnover.
   - A new gym config field, `ownCadenceWallIds`, lists walls on their own schedule (Portside and Starboard at Silver Street). Those walls never show "last week".
   - Since this is a guess, the copy says **"Oldest set: likely reset next"**, not a date.
5. **Held to the reset:**
   - The holder is the existing champion row: `banners.isChampion` for that set and band.
   - It's one mark per wall per band.
   - No champion means no mark.
   - To avoid clashing with the existing `banners` table, the crew column is `crews.banner_theme`.
6. **Rival crew:** a new table, `section_flips` (gym, section, from crew, to crew, at), written by the Crew Map when a section changes hands.
   - There's no backfill, so a crew has no rival until it has made 2 swaps after launch.
7. **Regular titles:**
   - A session-day is a day in the gym's time zone with at least one ascent of yours on that wall, repeats included, because showing up is the point.
   - The title is computed on request from the last 90 days of ascents.
   - When it moves to someone else, you get one inbox line and no push.
8. **Loss alerts** replace the current wall-taken push. They sit inside the existing `push_throttle`, one per climber per day in the gym's time zone, with losses batched into that one push.
9. **Banner themes** are a fixed list of six from the v2 crew mockup: Thermal, Cobalt Surf, Glacier Mint, Solar Flare, Blossom Dusk and Terracotta. Each is a flat placeholder pattern until the art phase supplies the art.

## Left to the builder

- Wording within the lines above (voice spec).
- Chip size and placement details at 390 px.
- How "sends to take" handles the 25-point easier-climb cap across several candidate climbs. A greedy pick of the highest-scoring climbs you haven't ticked is acceptable.
- Whether the heat map turns.
- Test names. Must include:
  - "1 send" is shown only when a single climb you haven't ticked beats the gap;
  - ties stay with the holder;
  - nothing in reach shows no chips;
  - offline recompute after a log.
