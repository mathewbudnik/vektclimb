# Territory: two maps, one set of rules (design, 2026-11-27)

Status: draft for the owner. It builds on the read-through (`docs/2026-11-27-territory-readthrough.md`) and on the owner's answers on 27 Nov.

## Why

The owner says territory "doesn't read" and isn't intuitive for a player or a crew. Different agents added rules and symbols on top of each other:
- The 11-23 rules spec describes a crew game that was never built.
- The build runs four separate per-tier maps instead.
- Seventeen signals share one map, and the map key explains five of them.

The aim is a territory game that balances three kinds of player now and later:
- **Solo climbers** grow by holding walls at their grade.
- **Crews** take whole sections of the gym together, with everyone contributing in their own way whatever their grade.
- **Multi-gym:** every rule here works for any gym from its config, with no per-gym code.

## Owner decisions (27 Nov)

1. **Two separate views, a Crew Map and an Individual Map.** You hold walls yourself, and your crew holds sections. Never mix them on one screen.
2. **Individual Map:** one per grade band (Base, Core, Prime, Apex), as today.
3. **Crew Map:** one map for the whole gym. Every member's sends count, scored relative to that climber's own grade.
4. **The clock is the set.** The gym resets about one wall a week (its oldest set), so a wall turns over roughly every 8 weeks. Portside and Starboard run their own schedule. A wall's race lasts as long as its current set.
5. **Words:**
   - "Zone" stays Plastic's wall name ("Zone 8").
   - The gym's areas are **sections** ("Zones 6–12 section", "Portside section").
6. **Contested stays visible.** You should see when someone is trying to take a wall. The contested badge keeps the swords, in the two sides' colours.
7. **Crew balance:** a crew's score in a section is divided by how many sections it already holds (approach 1 below).
8. **Already approved and being built in another session:** the Individual Map's look (`2026-11-27-individual-map-inks-design.md`, branch `gemini-v2`). It covers personal inks from an eight-ink palette, indigo for you, and a soft blend along a contested wall. This design doesn't redo that work; it supplies the rules it runs on.

## Goals

- A climber can say, without tapping, who holds each wall on their band (Individual) and each section (Crew), and where the live fights are.
- On a crew of mixed grades, a V2 climber's good session moves a section as much as a V8 climber's.
- A big crew can't take the whole gym on headcount alone.
- The map shows at most six kinds of signal per view, and the map key explains every one of them.
- One send can never take more than one wall.

## Non-goals

- The crew bounty and dynasty titles (rules spec §6). They come after the Crew Map has run for a month.
- Personal ink picking and the Individual blend, which the other session owns.
- The dark aubergine surface, floor pads drawn to the gym's real outline, the overhang lips, and new icon art. These are owner direction calls tracked in `docs/CLAW_HANDOFF.md` and the art plan.
- The TV view.

## Anti-goals (a failure even if it works)

- Colour is the only cue. Every state has words in its sheet and in the map key.
- Grade bands compete with each other on the Individual Map.
- Crew scoring that makes a casual member a drag on their crew.
- The map turns or zooms slower than today at 390 px.

## Approaches considered (crew balance)

| | Approach | Trade-off | Picked |
|---|---|---|---|
| 1 | **Holding more costs more:** a crew's section score ÷ (1 + sections it holds − 1) | No one's sends are capped. The 11-23 simulation showed the biggest crew's share of areas dropping from 76% to 41%, without the board flip-flopping. | **Yes (owner)** |
| 2 | Only a crew's top 4 climbers count in each section | Simple to explain, but the 5th member's sends do nothing there. | No |
| 3 | The members' average instead of their sum | Small crews compete evenly, but a casual member drags the crew down. | No |

Rejected earlier in this conversation:
- **A weekly reset of every wall.** The gym turns over one wall a week, not all of them, so the set is the natural clock.
- **Dropping contested.** The owner wants to see live fights.
- **The word "sector".** It felt cheesy.

## The rules

### Shared by both maps

- **Points per send** are relative to the climber's own band, and the values are unchanged:
  - at your band: 100 (a flash is 120);
  - harder: 130;
  - easier: 25, at most 2 per wall per set.
- **Stand-in climbs.** Where a wall has nothing at your band, its nearest-grade climbs score as your band (built 11-25, unchanged).
- **The clock is the set.** A wall's standings run for its current set and restart when it's reset. The old set is banked to its holder (unchanged).
- **Fade** is unchanged: a 96-hour shield after your last send on the wall, then −10% a day.
  - On the map, fade only thins the holder's ink: the dot screen gets lighter.
  - No hourglass and no hatching.
- **Contested** gets a new meaning. A wall is contested when both are true:
  - someone other than the holder sent on its current set in the last 48 hours;
  - that challenger is within one at-band send (100 points) of the holder.

  This replaces today's "runner-up within 10%". It ends 48 hours after the challenger's last send there, or the moment the wall flips. *Claude's call.*
  - Both numbers are gym config fields (`contestedWithinPoints: 100`, `contestedWindowHours: 48`) that replace `contestedWithin`, so every gym can tune them.
  - "Within 100" is measured on live points, after fade.
  - Bounties keep their own eligibility rule (`second >= top / 2` in `bounties.ts`). That rule decides which walls are good targets, not what the map shows.

### Individual Map (per band)

- **No more pooling.** Every wall has its own race on every band. The rule that pools walls with fewer than 3 climbs into their area is removed: stand-in climbs already make every wall winnable. This ends "one send took 7 walls".
- **Holding a wall:** most live points on it at your band. Ties stay with whoever got there first (unchanged).
- **Section podiums** (today's "zone podiums"): every week, the top 3 climbers in each section on your band's map earn 30, 20 and 10 XP into Divisions.
  - What changes: they're ranked **by climber, on points** (the sum of their live points on the section's walls at that band, from sends that week), not by crew on walls held.
  - The guard stays: you place only if you sent in the section that week.
  - *Claude's call:* the Individual Map is about you. Crews already have their own prize on the Crew Map.
- **The Individual Map has no section holder.** Sections aren't ranked there; only walls and podiums are.
- **Bounties** show here, unchanged.
- **Solo climbers** play here. Joining a crew doesn't change anything on this map.

### Crew Map (whole gym)

- **One map for all bands.** A send counts once on the Crew Map, with the same points it scored on its band.
- **Repeats count for crews.** A repeat of a climb you've already ticked scores 30% of the value it scored the first time, toward the Crew Map only. Today repeats score 0.
  - **Taper:** your nth repeat on the same wall on the same day (in the gym's time zone) is multiplied by 100%, 100%, 70%, 50%, then 35% for the 5th and every one after. So the 3rd repeat on a wall in a day scores 30% × 70% = 21% of its value.
  - **Repeat points are a separate stream.** They only feed the Crew Map, and they never make or break a hold on the Individual Map.
  - **Activity:**
    - A repeat counts as activity for a contested *section*, but not for a contested *wall*.
    - It refreshes your fade on that wall at most once a week, as the rules spec says.
  - This is the 11-23 simulation's chosen rule. It lets a small, keen crew keep contributing after ticking everything at its grade.
- **A crew's raw score in a section** = the sum of every member's live points (fade applied) on the current sets of that section's walls, across all bands, plus their repeat points.
  - A climber who changed band mid-set has points under two bands on the same wall. Both count, because each send still counts once. *Claude's call.*
- **The adjusted score** is handed out one section at a time, computed fresh each time. It uses no stored history, so a rebuild, a replay of a past week and the simulation all give the same answer. *Claude's call, revised 2026-11-28.*
  1. Every crew starts holding 0 sections. A crew's quotient in a section = raw ÷ (sections it holds so far + 1).
  2. Of the sections still open, the crew with the highest quotient anywhere takes that section. Repeat until no open section has a crew with raw above 0.
  - The holder is the crew that took the section. Its adjusted score there is raw ÷ the sections it ends up holding; a challenger's is raw ÷ (its sections + 1), what it would score if it took this one.
  - Ties stay with the holder from the previous recompute, the one piece of state, as walls already do.
  - Why not two passes (the first draft): the crew leading everywhere got the biggest divisor and lost every section. With 8 climbers against two crews of 3 at even output, it held 0 of 6. One-at-a-time gives it 4 of 6, so it's trimmed, not inverted. The 11-23 simulation's lagged divisor (yesterday's count) flips the whole board between recomputes in that case, because GymRoom recomputes on every send.
- **Climbers without a crew** count as a crew of one, as they do today.
- **Contested section:** the runner-up crew's adjusted score (raw ÷ its sections + 1) is within 100 points of the holder's, and that crew sent in the section in the last 48 hours. Same idea as a contested wall.
- **The gym title:** the crew holding the most sections at the end of the calendar month holds the gym for the next month. Ties stay with the holder.
  - This is the only monthly clock left.
  - It drops the rules spec's "4 of 6": with a divisor in place, "most sections" can always be decided. *Claude's call.*

## How it looks

Both maps share one visual language, built on the Indigo palette and the v2 mockups (`docs/screenshots/v2-mockups/`).

### Shared

- **Hold pins (owner's #6).** Each climb is a round pin in its hold colour with a paper ring, so it reads on any ink. The wall face carries only territory ink, with no per-climb colour stripe on the face.
  - Gemini's uncommitted `IsoWall` change, which replaces hold colours with an indigo tint, is not taken.
- **Selection** is citron `#E5D849`: a citron top on a selected wall, and a citron ring on a selected section badge. It replaces today's dashed indigo outline, so indigo only ever means "you or your crew".
- **Contested:**
  - on the wall: the two sides' inks blend along the face, as in the Individual inks design;
  - on the section badge: split in two, with swords in the two sides' colours.
- **Halftone stays.** It's the map's signature (DESIGN.md), and fade thins it.
- **Walls nobody holds:** ink outline and paper, as today.
- **Wall tags stay hidden on the whole-gym view** (unchanged from the area-markers design).

### Individual Map

- Owned by the Individual inks design: personal inks, indigo for you, and a blend on contested walls.
- **Floors stay blank.** Sections aren't the prize here.
- **Badges:** bounty badges only. No section badges on this map; section podiums live in the section sheet.
- **Header line:** "4 held · 2 contested" for you on this band.

### Crew Map

- **Walls are drawn plain** (outline and paper). The prize is the section, so walls don't carry crew ink.
- **Each section's floor** is tinted in the holding crew's ink:
  - your crew is always indigo;
  - other crews use their picked ink from the same eight-ink palette (a crew picks its ink in Crew; until then it gets a stable default from its id);
  - a contested section blends the two crews' inks across its floor.
- **One badge per section,** placed over the section's own floor and never over another section's walls:
  - the holding crew's initials in their ink, or a dashed circle when the section is open;
  - the section name;
  - one line underneath: "Low Tide holds", "Contested", or "Open".
- **No grade picker** on the Crew Map.
- **Header line:** "Low Tide holds 3 of 6 sections".
- **A legend** of the crews on the map, as in the v2 crew mockup.

### Signals per view

| Individual Map | Crew Map |
|---|---|
| Wall ink (who holds it) | Section floor ink (which crew holds it) |
| Ink density (how strongly held, and fade) | Section badge (holder, name, state) |
| Blend plus swords (contested) | Blend plus swords (contested) |
| Hold pins (climbs) | Hold pins (climbs) |
| Citron (selected) | Citron (selected) |
| Bounty badge | — |

The map key lists exactly these, in plain words. Today's key copy ("Rivals are actively fighting to take it") is replaced with plain lines such as "Someone is within one send of taking it."

### Sheets

- **The wall sheet** (from either map) names the holder and the gap in one sentence: "Ana holds Zone 8 with 300. You have 220, one send takes it."
  - The duel bar shows you against the holder (the Individual inks design fixes this too).
  - On the Crew Map, the sheet adds one line: "Counts toward the Zones 6–12 section."
- **The section sheet** shows:
  - the section's crew standings: raw score, adjusted score, and the number of sections each crew holds;
  - what each member of your crew added this set;
  - this week's section podium for your band.

## Words

| Thing | Word |
|---|---|
| A single wall (from Plastic) | Its Plastic name: "Zone 8", "Portside" |
| A group of walls | Section: "Zones 6–12 section" |
| The weekly top 3 | Section podium |
| Today's "Zones" button | "Sections" |

Remove every remaining "zone" that means an area. In code, `zone`, `region` and `area` identifiers can stay; only the copy changes. *Claude's call.*

## Changeover

- Territory is computed from ascents, so the new rules apply with a rebuild of each gym's state. No data migration is needed for the rules.
- Live holders will change when it ships: pooled walls split, and the Crew Map scores across bands. The owner should expect the live map to look different the day it ships.
- A crew ink needs a nullable `crews.ink` column. The Individual inks work adds `players.ink`; this mirrors it for crews.
- **Ordering:** the Individual inks branch (`gemini-v2`) lands first. This work builds on its palette and blend.
  - That design keeps today's crew view as the default and leaves it unchanged.
  - This design then **replaces** that crew view with the Crew Map. It also takes over the Crew | Individual switch, and the Crew Map becomes the default.
  - The TV stays on today's per-band crew view until a TV design says otherwise.
- **Edge cases:**
  - A wall with no section (`regionId` null) counts on the Individual Map but not on the Crew Map.
  - A section whose walls are all on fresh sets shows as open and doesn't count toward any crew's n.

## Left to the builder

- How to split the work into tasks and in what order (engine rules, then the Crew Map scoring, then the map views).
- Whether the Crew Map is a second GymRoom state or derived from the per-band layers on read. The same goes for its payload shape: design it against the DTOs as they stand once `gemini-v2` has landed.
- The exact blend for a contested section floor.
- The badge placement fix: keep each badge over its own section's floor, using the section's floor polygon rather than its walls' bounding box.
- Test names. The 11-23 simulation numbers are the reference for a test that a big crew doesn't sweep the gym.

## Open for the owner

- Should a crew be able to pick indigo or red as its ink? This design says no: indigo means "you", and red means "rival" in the old map.
- Is a month the right clock for the gym title, or should it follow something else?
