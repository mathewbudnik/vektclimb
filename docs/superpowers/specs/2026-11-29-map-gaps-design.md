# Map gaps: wiring Gemini's map art into the two-maps rules (design, 2026-11-29)

Status: draft for the owner.

Builds on:
- `2026-11-27-territory-two-maps-design.md` (the rules; "two-maps")
- `2026-11-27-individual-map-inks-design.md` (personal inks and wall blends; built)
- `2026-11-28-territory-tonight-and-hooks-design.md` (Tonight; approved, not built)

## Why

Gemini's v2 mock-ups (`http://127.0.0.1:4190/mockups?tab=map`, screenshots in `docs/screenshots/v2-mockups/`) show a map the live app doesn't have yet:
- section stats ("Arch Stats");
- a contest gradient on section floors;
- pie badges;
- floors filled out to the gym's real pads.

The owner made those mock-ups with Gemini as **art direction only**. The logic behind them was never worked out.

**Owner, 2026-11-29:** "Gemini's word is not law." Where the mock-ups contradict our specs, our specs win, and Gemini's look is fitted onto our rules.

## Owner decisions (29 Nov)

1. Gemini's mock-ups are art direction. Our rules decide the logic.
2. **The background stays paper with the faint dot grid** (as in `DESIGN.md`). The dark Aubergine Matte surface in the mock-ups and in `docs/CLAW_HANDOFF.md` is dropped.
3. The owner handed over the rest. The calls below are Claude's, flagged *Claude's call*.

## What's built today (multi-gym `304ff42`)

- **Crew | Individual switch.** Individual has personal inks, a wall blend by share, a climber key and an ink picker.
- **Crew Map:**
  - section floors in the holding crew's ink, drawn as one merged shape per section;
  - one initials badge per section, with swords when contested and a citron ring when selected;
  - a section sheet with standings and your crew's contributions.
- **Wall sheet:** a race sentence ("Ana holds Zone 8 with 300. You have 220, one send takes it.") from `apps/web/src/map/race.ts`.
- **Engine:** `packages/engine/src/crewMap.ts` hands sections out one at a time by `raw / (held + 1)`. It marks a section contested when the runner-up's adjusted score is within `contestedWithinPoints` (100) and that crew sent there within `contestedWindowHours` (48).

## Goals

- Opening a section tells a crew member, in one sentence, what it would take to win it, and **what it would cost elsewhere**.
- A contested section shows how close the fight is, on the floor and on the badge, from the same number.
- Silver Street's floors fill out to its real pads, and every other gym still draws correctly with no pad data.
- Tonight can be built straight on top of these numbers.

## Non-goals

- The dark map surface (decision 2).
- New rules. Scoring, the divisor, contested and the clock are unchanged from two-maps.
- Section podiums and the gym title. Both are specced in two-maps; this design doesn't touch them.
- A tool for tracing pads. For now pads are traced by hand into data.
- The Individual Map, beyond Tonight's chip.

## Anti-goals

- **A "sends to take it" number that isn't true.** It is never shown without the knock-on when there is one, and never shown when no number of sends would do it within the cap.
- **Colour as the only cue.** Every share on a floor or badge also has words in the sheet.
- **Gemini's four fixed stages as separate states.** Low, Mid, High and Taken Over are points on one continuous share, never a stored state.
- **A gym without pad data looking broken.**
- **Map pans or zooms getting slower at 390 px.**

## Approaches (build order)

| | Approach | Trade-off | Picked |
|---|---|---|---|
| A | **Logic first:** section numbers, then Tonight, then pads | Matches the 11-24 reset (flows first, art last). Tonight reuses the section numbers. Pads land last, so Silver Street keeps per-wall floors a bit longer | **Yes** (Claude's call) |
| B | Pads first | The map looks finished sooner, but it's art before flows, and the section logic still has to come before Tonight | No |
| C | One build of everything | One review, but too large to check at 390 px piece by piece | No |

Each part below ships and is reviewed on its own, in this order.

## Part 1. What it takes to win a section

### The rule

- **"Sends to take it"** for a crew X and a section S is the smallest whole number *k* from 1 to 5 such that, with *k* × 100 points added to X's raw score in S and nothing else changed, the allocation in `crewMap.ts` hands S to X.
  - 100 is one at-band send (`atTierPoints` in the gym config, not a literal).
  - A send by any member counts. "Sends" means crew sends, not yours alone.
- **The knock-on** is every other section whose holder changes in that same rerun:
  - sections X loses, and to whom;
  - sections X gains as a side effect (rare, but possible).
- **Past 5 sends**, the sheet says "More than 5 sends", with no knock-on. *Claude's call:* past five the number isn't actionable, and a long search on every open would cost time.
- **Ties:** the current holder is treated as the previous holder, so ties stay with them, as the engine does. The payload has no `reachedAt`, so a tie on the second tie-break can come out differently from the server. This only happens on an exact tie in adjusted score. *Claude's call:* accept it; the next recompute shows the truth.

### Where it's computed

- **Pull the allocation loop in `crewMap.ts` out into a pure exported function** in `packages/engine`:
  - `allocateSections(raw: Map<sectionId, Map<side, number>>, prevHolder: Map<sectionId, side | undefined>)`
  - It returns the holder per section and the count each side holds.
  - `crewMap()` calls it, so the server's behaviour is unchanged. A unit test pins this to today's output on the existing fixtures.
- **Add `takeSection(raw, prevHolder, section, side, perSend, cap = 5)`.** It returns `{ sends: number | null, loses: {section, to}[], gains: section[] }`.
- **The web app calls it on the client** from the `crewMap` payload it already has (`standings[].raw` per section). It already depends on `@vekt/engine`.
  - No payload change, and nothing per viewer on the server: the GymRoom broadcast stays the same for everyone.
  - *Claude's call:* it's at most 5 reruns of a loop over about 6 sections, so it's instant on a phone.

### What the climber sees: the section sheet

The top of the section sheet becomes Gemini's stats block, in our words:

```
Arch                                     Contested
Low Tide 300 · Redpoint 280
[███████████████████▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒]   (bar: holder ink → challenger ink, split at the share)
Redpoint: 1 send takes Arch.
Low Tide: you hold it by 20.
```

- **Scores** are adjusted scores, rounded to whole numbers. The full standings (raw, adjusted, sections held) stay below, as two-maps specifies.
- **The bar** shows holder against runner-up. Its split is the share (below).
- **The sentence, by viewer:**

| You are | Line |
|---|---|
| In the holding crew | "You hold Arch by 20." When contested, add "Redpoint is 1 send from taking it", using the runner-up's `takeSection(...).sends`, not the contested flag |
| Anyone, section open | "Open. 1 send takes it." No bar |
| In another crew with points here | "2 sends takes Arch." Plus the knock-on if there is one: "Portside would go to Redpoint." |
| In another crew with no points here | Same as above (they start from 0). |
| Not in a crew | A crewless climber is a crew of one (two-maps), so same as above |
| Signed out | No sentence, just the scores and the bar |

- The knock-on names at most 2 sections. More than that becomes "and 2 more sections would change hands".
- **Words:** "takes", never "overtakes". Crew names in their ink, as `race.ts` already does for walls. Your crew is always indigo.

## Part 2. How close a fight is: share, floor and badge

- **Share** for a section with a holder and a runner-up = holder adjusted ÷ (holder adjusted + runner-up adjusted).
  - The runner-up's adjusted score is `raw / (held + 1)`, as in two-maps.
  - With no runner-up, the share is 1.
- **Floor:** a section is drawn as a blend **only while it is contested** (the engine's existing flag). The blend's midpoint sits at the share, using the existing `blendStops(share)` in `print.tsx`.
  - Today `FloorZones.tsx` hard-codes `blendStops(0.5)`; that becomes the section's share.
  - A section that isn't contested is one clean ink.
  - *Claude's call:* this keeps the crew map calm. The Individual Map blends whenever a rival has points, but crews have far fewer, bigger prizes, and a blend on every held section would read as a gym-wide fight.
- **Badge:** a contested section's badge becomes a pie.
  - The holder's ink fills `share` of the circle, and the challenger's ink fills the rest, starting from 12 o'clock and going clockwise.
  - The swords stay on top, and the initials go.
  - A badge that isn't contested is unchanged.
- **Map key:** add nothing new; the pie is the same signal as two inks and swords. Fix the crew key's copy, though.
  - A section is contested when the runner-up is within 100 *adjusted* points. One send adds 100 *raw* points, and raw is divided by (sections held + 1). So a contested section can need more than one send.
  - "Within one send of taking it" is therefore not always true on the Crew Map. It becomes "another crew is close, and sent here in the last two days".
  - Sentences in the sheet always use `takeSection`, never the contested flag.
  - The Individual Map's wall line is unaffected: walls have no divisor. *Claude's call.*
- **Low / Mid / High / Taken Over** from the mock-ups are not states. They're what the continuous share looks like at 0.2, 0.5, 0.8 and 1.

## Part 3. Tonight

Build `2026-11-28-territory-tonight-and-hooks-design.md` as approved, with one change:
- **The Crew Map's "in reach" uses `takeSection` from Part 1** (sends ≤ the cap that spec sets). That way the map chip and the section sheet never disagree.

Its remaining open questions are settled in its own plan, not here.

## Part 4. Full pads (Silver Street first)

- **Pads are per-gym data, not code.** A gym can carry `padsJson`: region id → one closed outline in plan coordinates (the same space as `GymWall.zone`). Optionally it also carries:
  - overhang-lip polylines;
  - "exterior-only" stroke runs for pads that share an aisle.
- **Storage:** a nullable `gyms.pads_json` column (new migration plus journal entry), validated with zod in `packages/shared`.
- **Payload:** passed through as `gym.pads`, which is optional so older payloads parse.
- **Silver Street's values** come from Gemini's traced `docs/superpowers/specs/sst-pad-geometry.json`:
  - `regionPadsPlan` → pads;
  - `overhangLipsPlan` → lips;
  - `sharedCorridorExteriorStrokesPlan` → exterior strokes.
  - They're loaded by a one-off seed script. Remote D1 needs the owner's yes, as always.
- **Drawing, Crew Map, held section with a pad:** fill the pad in the holder's ink, or the share blend when contested, with the same tint, halftone and single edge as today's merged floor.
  - The edge follows the pad's exterior strokes only, so Portside and Arch have no line down their shared aisle.
  - Lips draw as one dashed paper line per pad (Gemini: `stroke-dasharray 3.5 3`, round caps), the same colour for everyone.
- **Fallbacks:**
  - A region without a pad, or a gym without `pads`, keeps today's merged per-wall footprints.
  - An open section with a pad keeps today's look (paper and faint outline).
  - The Individual Map keeps floors blank, per two-maps.
- **Why not derive pads from Plastic:** of Silver Street's 10 Plastic floor lines, only one is a closed outline. Tracing once per gym is reliable; guessing outlines from open lines is not.
- Memorial City and Katy get pads when someone traces them. Until then they use the fallback.

## Connections to the rest of the project

| Area | Effect |
|---|---|
| `packages/engine/crewMap.ts` | The allocation is pulled out into a function. Behaviour is unchanged, pinned by a test |
| `apps/web/src/map/GymSheet.tsx`, `territoryCopy.ts` | Section view: the stats block and its sentence |
| `apps/web/src/map/FloorZones.tsx` | Share-driven blend; pad fill and lips (Part 4) |
| `apps/web/src/map/AreaMarkers.tsx` | Pie badge when contested |
| `MapKey.tsx` / `CrewMapKey.tsx` | No new lines; check the copy still matches |
| Tonight | Reads `takeSection` for crew reach |
| Multi-gym | Parts 1–3 need no gym data. Part 4 falls back when a gym has no pads |
| TV view | Untouched (non-goal in two-maps) |
| `docs/CLAW_HANDOFF.md` | Add a note at the top saying dark-first is dropped (decision 2) and that this design supersedes its map section |

## Left to the builder

- The exact bar height and badge sizes, within `DESIGN.md` and the phone rules (44 px targets).
- The pie's paths: SVG arcs or a conic gradient, whichever stays crisp when the map zooms.
- The seed script's shape, and where SST's pad JSON lives once it's data (it moves out of `docs/`).
- Test fixtures for knock-on cases. At least one must show taking a section costing another.

## Checks

At 375×667, 390×844 and 1280×800, per CLAUDE.md:
- a contested section open in the sheet;
- a section where taking it costs another;
- a section more than 5 sends away;
- a signed-out view;
- Silver Street with pads, and Memorial City without.
