# VEKT rewards catalogue

Status: draft 1, 2026-11-23. Built from:
- the brief (identity, exclusivity);
- the flows (Flow 7 unlocks, the permanence rule, the celebration ladder);
- the game rules (XP, bounty);
- the progression spec (mastery tiers, Set Banners, wall banners).

Owner review 2026-11-23: podium metallics, Fluorescent Green, month-as-season and plain style titles are decided.

## 1. Rules every reward follows

| Rule | Why (proven) |
|---|---|
| **Earned, never bought.** No store, no premium currency. | Brief. Rarity only means something if money can't buy it. |
| **Never random.** No packs, crates or random drops. Every reward has a stated way to earn it. | Loot boxes are regulated as gambling in Belgium and restricted in the Netherlands. Not acceptable for a 13+ audience. |
| **Never taken away.** The only exception is a *live* finish, which shows only while the spot is held. | Overwatch's model (owner's choice). Loss aversion stays on the map, not in the locker. |
| **Locked items show how to get them.** | Overwatch and Fortnite lockers. A visible goal beats a surprise. |
| **Rarity is honest.** Each item shows how many climbers at the gym have it: "9 climbers at Silver Street have Metallic Gold." | Steam's global achievement percentages: a real count is worth more than a "Legendary" label. |
| **Celebration scales with rarity.** A common unlock is a line; a rare one is a card. | Flows; Apple HIG restraint; Duolingo milestones. |
| **Rewards never touch territory.** XP, boosters and cosmetics never add wall or area points. | Fairness first (brief principles). |

## 2. Rarity ladder

| Rarity | How it shows | Typical earn time for a regular (twice a week) |
|---|---|---|
| **Common** | A line in the tick sentence | Every session |
| **Uncommon** | A line plus a locker dot | Every 1–3 weeks |
| **Rare** | A card that stays until dismissed, with "Equip" | Every 1–3 months |
| **Exclusive** | Big card, a headline, the TV | A few times a year, at most |
| **Live** | Shows on your walls and name only while held | While you hold the spot |

## 3. XP (the volume layer)

Levels are uncapped and never reset. They use the existing curve: level *n* needs 100·(n−1)² XP. Level 5 is 1,600 XP, level 10 is 8,100 and level 20 is 36,100.

| Source | XP | Notes |
|---|---|---|
| Tick (first send of a climb) | 10 | Existing `xpPerSend` |
| Flash bonus | +5 | |
| Lap | 3 | Diminishing returns per wall per day (game rules §4) |
| Tick in your antistyle | ×1.5 | Progression spec. XP only. |
| Session mission | 25 each | Up to 3 a session (flows) |
| Weekly streak (3 sessions in a week) | 50 | Weekly, never daily. Rest days are never punished. |
| Take a wall | 50 | |
| Hold a wall at month end | 100 per wall | |
| Set banked to you | ~13 per day held | Existing banking ("held it 18 days: +240 XP") |
| First ascent in VEKT (first to tick a new climb) | 50 | |
| Take an area off the bounty crew | 250 × bounty level | Game rules §6 |
| Take a bounty wall | 150 | Game rules §6 |

**Pacing check:** a rough estimate. Session sizes and wall counts come from the balance simulation's player types.

| Player | XP a month | Level after month 1 | After 3 months | After 12 months |
|---|---|---|---|---|
| Casual (once a week, ~9 sends) | ~700 | 3 | 5 | 10 |
| Regular (twice a week, ~11 sends) | ~2,000 | 5 | 8 | 16 |
| Keen (3 times a week, ~20 sends) | ~4,000 | 7 | 11 | 22 |

The square-root curve gives everyone a level-up about every session at first, then slows to roughly monthly for a regular after half a year. That's the Duolingo and Clash shape: early wins come fast and depth comes later. Because levels are uncapped, keen climbers never hit a ceiling.

## 4. The locker

### 4.1 Inks (riso-style spot colours)

**Starter set.** All 8 open at your **first wall**, chosen in the ink picker (flows, the Pokémon GO pattern). Until then, ticks print in house ink.

| Ink | Notes |
|---|---|
| Federal Blue | |
| Bright Red | |
| Teal | |
| Yellow | Check that it reads against paper on the map |
| Green | |
| Purple | |
| Orange | |
| Burgundy | |

- Names follow real riso drum colours, so the set sounds like a print shop, not a paint app.
- **Cobalt and vermilion stay house inks** (interface only), so the UI never gets confused with a player. No player ink may sit close to them.
- **Readability.** 8 inks × 4 starter screens = 32 combinations. Agreed for now; test it in the wireframes and the pilot, and change it if walls get hard to tell apart.

**Earned inks.** These are finishes: the ink itself is the rarity.

**The podium metallics.** Finish a month in your division's top 3 and you earn that metallic for good (decided 2026-11-23):

| Ink | Rarity | How to earn it |
|---|---|---|
| **Metallic Gold** | Exclusive | 1st in your division at month end |
| **Metallic Silver** | Rare | 2nd in your division at month end |
| **Metallic Bronze** | Rare | 3rd in your division at month end |

**Fluorescents:**

| Ink | Rarity | How to earn it |
|---|---|---|
| **Fluorescent Pink** | Rare | Reach Apex (brief) |
| **Fluorescent Green** | Rare | Hold an Apex wall at month end. It replaces Fluorescent Orange, which sat too close to vermilion. |

- Once you've earned a metallic, it stays even if you never place again.
- Each division has its own podium, so a Base climber can earn gold.
- Rarity counts show how many climbers hold each one.

**My call:** the brief's "metallic for holding a wall three months" moves to the **Bleed** screen (4.2). Gold now means 1st place, and a 3-month hold deserves its own exclusive item.

### 4.2 Screens (the pattern your ink prints in)

| Screen | Rarity | How to earn it |
|---|---|---|
| Solid, Halftone, Lines, Grain | Starter | First wall |
| Crosshatch | Uncommon | Level 5 |
| Stipple | Uncommon | Level 10 |
| Wave | Rare | Level 15 |
| **Misprint** (a riso registration offset) | Rare | Level 20 |
| **Bleed** (animated; ink slowly soaks into the paper) | Exclusive | Hold any wall at month end three months in a row (the brief's 3-month reward) |
| **Bounty** (animated) | Exclusive | Claim a crew bounty (game rules §6) |

### 4.3 Live finishes (shown only while held)

| Finish | Who shows it | Where |
|---|---|---|
| **Crown** (an animated print over your ink) | Members of the current gym holder crew | Their walls, their names, the TV |
| **Top** | The current #1 in each division | Their walls and name in the standings |

The moment the spot is lost, the live finish goes. The permanent title from earning it stays.

### 4.4 Titles (shown next to your name, one equipped)

**Dated titles** are permanent: they say what happened and when.

| Title | Rarity | Earned by |
|---|---|---|
| "Gym holder, November 2026" | Exclusive | Your crew wins the gym |
| "Held the gym 3 months running" | Exclusive | The dynasty title grows with the streak |
| "Ended Low Tide's run, March 2027" | Exclusive | Your crew claims a bounty |
| "Held Arch 3 months" | Exclusive | Comes with the Bleed screen |
| "1st in Prime, February 2027" (also 2nd and 3rd) | Rare | Top 3 in your division at month end. Comes with that podium metallic. |

**Seasons: the month is the season.**
- The owner wasn't sure whether VEKT needs seasons. It already has them: the board resets clean every month, and titles carry the month.
- Clash Royale runs monthly seasons in the same way.
- A separate season layer on top (quarters, say) would add a second clock to explain, for no new behaviour. So: no extra seasons in the pilot.
- Revisit if monthly titles start to feel too common.
- "First into Prime" is dropped.

**Standing titles** have no date:

| Title | Rarity | Earned by |
|---|---|---|
| Style titles: **Slab**, **Crimp**, **Steep**, **Compression**, **Dyno** | Rare | Gold mastery in that style (progression spec: 5/20/50 sends for bronze/silver/gold). Plain words any climber reads straight away (decided). |
| "All-round V5" | Rare | Your all-round grade: the highest grade you've sent in every style |
| "Punter" | Starter | Everyone starts with it. It's a VEKT joke, in the voice doc ("Everyone's a punter on day one"). Never forced: you can equip nothing. (Decided.) |

### 4.5 Banners

| Banner | Rarity | How to earn it |
|---|---|---|
| **Set Banner**, in the wall's shape, in your ink | Uncommon | The set was banked to you when it reset (flows) |
| Set Banner **gold edge** | Rare | You ticked every climb in that set in your division |
| **Wall banner** | Rare | 10 sends on one wall, across sets (progression spec) |
| **Crew banner** | Crew | The leader builds it from about 10 Swiss and Bauhaus presets (flows) |

## 5. The record (marks)

Plain dated lines on the profile, never badges (progression spec: no badge chips). Each mark is a common or uncommon unlock the first time. Many marks have counts that grow.

| Group | Marks |
|---|---|
| **Firsts** | First wall. First flash at your level. New max grade. First tick in a new division. First FA. |
| **Taking** | Walls taken (count). Took it back within 2 days (revenge). Dethroned a 30-day holder. Bounties claimed. |
| **Holding** | Longest hold. Walls held at month end (count). Months held. |
| **Sets** | Sets banked. Full sets ticked (gold edges). FAs (count). |
| **Range** | All-round grade. Styles at gold. Technique branches open (mastery tree). |
| **Rhythm** | Weekly streaks of 4, 12, 26 and 52 weeks. |
| **Crew** | Areas taken for the crew. Months in a crew that took the gym. |

## 6. Boosters (earned, never bought)

| Booster | How to earn it | Effect |
|---|---|---|
| **Antistyle booster** | Finish the weekly weakness challenge (3 sends in your antistyle) | Double mastery in your antistyle for your next session |
| **Fresh-set booster** | Tick 3 climbs from a set in its first 3 days | ×1.5 XP on that set for a week |

Boosters affect XP and mastery only, never territory. Only one is active at a time, and it's shown as a single line, not a timer bar.

## 7. What each moment pays (celebration ladder)

| Moment | Usual reward | Form |
|---|---|---|
| Tick | XP, mission progress | Stamp and sentence |
| Take a wall | 50 XP, maybe a mark | Card, about 3 seconds |
| First wall | Ink and screen picker, the "First wall" mark | Card that stays |
| Level-up | Sometimes a screen (levels 5, 10, 15, 20) | Line, or a card if a screen unlocks |
| Mastery gold | Style title | Card that stays |
| Month end | Hold XP, dated titles, the poster | The month poster |
| Gym title or bounty claim | Dated title, a live or exclusive finish | Big card, headline, TV |

## 8. Later (not in the pilot)

- **The climb collection** (one card per climb, shiny when witnessed, rare once retired). Planned in the progression spec; the screens doc lists it as later.
- Seasonal inks tied to gym events.
- Cross-gym rewards, once gym-vs-gym exists.

## 9. Build notes

- `apps/web/src/design/patterns.ts` has 3 inks (`vermilion`, `cobalt`, `ink`). The 8 starter inks plus 4 earned inks need adding, each with a light and a dark version that reads on paper.
- Screens map onto the existing dither and pattern system. Animated screens need a reduced-motion fallback: the still version.
- The rarity counts ("9 climbers have…") need one count query per item per gym, cached daily.
