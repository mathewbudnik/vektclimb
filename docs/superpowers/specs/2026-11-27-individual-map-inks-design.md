# Individual map: personal inks blended by share

Status: draft for the owner's approval, 27 Nov 2026. Branch `gemini-v2` (off multi-gym `8e39e9e`).

## Why

The map today has two inks: indigo for you or your crew, red for everyone else. In a busy gym every wall you don't hold looks the same red, so you can't tell who you're fighting, and a wall that is nearly yours looks like one that's far away. The owner wants a solo view where each climber has their own colour, and a wall shows the fight on it: the climber sending most takes precedence, and the runner-up's colour blends in.

Gemini's approved mockup (`docs/screenshots/v2-mockups/map-individual-full-pad.png`) is the visual reference: personal inks over a halftone dot texture, with a soft gradient where two climbers fight over a wall. The owner picked the soft gradient over riso overprint and split bands (brainstorm board, 27 Nov).

## What the climber sees

- A **Crew | Individual** switch at the top of the map, next to the tier picker. The default is **Crew**: today's map, unchanged.
- In **Individual**, each wall face is drawn in its holder's ink as a halftone dot screen, like the current map.
- If someone else has points on that wall, their ink fades in from the far end of the wall. The fade sits where their shares meet:
  - holder share = top / (top + second), using the wall's top two live scores;
  - 100 % is one clean ink;
  - 50/50 is a centred blend.
- **You are indigo on your own screen.** Your walls, and your share of a fight, always print in indigo, so you can find yourself at a glance. Everyone else prints in the ink they picked. Other climbers see you in the ink you picked.
- Walls nobody holds stay as they are today (ink outline, paper).
- Tapping a wall opens the wall sheet as today. Its duel bar uses the same two inks and shows you against the holder, not against every rival added together (fixes playtest #23 in this view).
- A small key, like Gemini's "Solo Climbers" panel, lists the climbers visible on this tier with their ink dot.

## Personal inks

- **The palette:** eight riso inks. Indigo `#6F00FF` is not on it, because it's reserved for "you". Red `#F15060` is not on it either, because it means "rival" in the crew view.
  - Proposed, using Riso's own ink names: Teal `#00838A`, Fluorescent Pink `#FF48B0`, Sunflower `#FFB511`, Green `#00A95C`, Orange `#FF6C2F`, Aqua `#5EC8E5`, Burgundy `#914E72`, Medium Blue `#3255A4`.
  - Gemini's Solar and Mint map to Orange and Green.
- **Default:** each climber gets an ink from their user id, by a stable hash into the palette, until they pick one. Nobody sees "no colour".
- **Picking:** You tab, in the profile card area, as a row of eight ink swatches. The choice saves to the server, so other climbers see it.
- **Duplicates are allowed.** If the holder and runner-up share an ink, the runner-up's half uses a lighter tint of it, so the blend still reads.
- **Hidden or blocked climbers:** wherever a name shows as "A climber" today, the ink is a neutral grey. A colour shouldn't identify someone whose name is hidden.

## How it's built

**Server (worker, shared):**
- Migration `0020`: `players.ink TEXT NULL`, holding one of the eight ink ids. Add an entry to `apps/worker/migrations/meta/_journal.json` too.
  - The twin-climbs worktree, also cut from `8e39e9e`, may claim `0020` as well. Whichever branch merges second renumbers its migration and journal entry.
- `POST /api/me/ink {ink}`, validated against the palette. `/api/me` returns `ink`.
- `LayerStateDTO` holder and standings entries gain `ink`: the picked ink, else the hash default, else `null` when hidden.
  - GymRoom adds it where it already adds display names (`publicNames` → `withNames` / `toDto` in `apps/worker/src/gym-room.ts`), and it follows the same hide-when-blocked rules.
- The palette and the hash live in `packages/shared`, so the worker and the web app agree.

**Web:**
- `print.tsx`: an `inkForIndividual(layer, viewer)` that returns `{ a, b, share }` alongside today's `inkFor`. `a` and `b` are colours: indigo when the climber is the viewer, otherwise their ink.
- **Faces:** one shared white-dot halftone mask, counter-scaled with zoom like the current screens.
  - Each contested wall gets a `linearGradient` in user space along its base, from `a` to `b`. The stops sit at share ± 25 % of the wall's length.
  - A single-holder wall fills with `a`. The fill is masked by the dots.
  - Turn frames keep using flat fills (`flatStyle`) at the face's mean colour, so turning stays fast.
- **Tops and floor tint** follow the holder ink (`a`), as `zoneInk` does now for the crew view.
- The view switch lives in the map's URL state (`?view=individual`), so a shared link opens the same view. The last choice is remembered per device.
- The TV (`/tv`) stays on the crew view. Unchanged.

## Not in this piece (from Gemini's handoff, later pieces)

- Full floor pads to Silver Street's real outline, shared-corridor strokes and dotted overhang lips (`sst-pad-geometry.json`). This is the next piece; it applies to both views.
- Per-crew colours in the crew view. Today's indigo/red crew map stays.
- The dark "Aubergine" surface, Gemini's faceted icons, the crew banner screen and the send-screen helix triad. These are open direction calls for the owner and are not decided here.
- The 4-tier legend (20/50/80/100 %). The blend is continuous; the stats panel's "need +2 sends to pass" comes later with the wall sheet work.

## Goals and anti-goals

- **Goal:** in Individual view, a climber can say who holds every wall and which walls are close fights, without tapping.
- **Goal:** your own walls stand out in indigo in both views.
- **Anti-goal:** the crew view changes. It must look exactly as it does now.
- **Anti-goal:** colour is the only cue. Wall sheet text still names the holder and the gap.
- **Anti-goal:** turning or zooming the map gets slower. Check at 390 px with all walls held.

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| Riso overprint: two dot screens at different angles | Most print-like, but busy at phone size, and the mixed colours are hard to name | No |
| **Soft gradient over a dot mask** | Reads as a blend, matches Gemini's approved mockup, one gradient per contested wall | **Yes (owner, 27 Nov)** |
| Split bands sized by share | Easiest to read, but looks like a chart, not territory | No |

## Calls I made (owner can veto)

- You print in indigo on your own screen; the ink you pick is what others see.
- Indigo and red are left out of the palette.
- Hidden climbers print grey.
- The holder's ink starts at the wall's first end, and the runner-up fades in from the far end.
- Crew stays the default view.
- Floor pads are a separate next piece.

## Left to the builder

- The exact hash function and swatch layout.
- Gradient stop easing.
- How the lighter tint is computed for a shared ink.
- Test names.
