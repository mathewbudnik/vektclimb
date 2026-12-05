# Climber DNA and the mini helix

Status: **approved by the owner, 2026-12-03.** Nothing here is built.

**Layout follows the live sheet.** The mocks in `docs/screenshots/helix-mini/` show the helix, not the screen layout. The after-logging sheet is the one in `apps/web/src/log/TickMoment.tsx` (identity pass, commit 845f0e1), with the wording the check-in plan's task 6 adds. The build changes only two things in it: the mini helix takes the level bar's place beside the gold XP slab, and the tag step joins the scout step below the division chip. Everything else on the sheet stays as those sessions build it.

**The 3D cable look is the helix everywhere** *(owner, 2026-12-03)*: the mini, the DNA on You, and other people's DNA all use the Blender cable look, with no flat 2D version.
Marks: *(owner)* is what the owner said or picked. *(call)* is Claude's choice, open to veto.

## Intent

The helix becomes a climber's DNA: the picture of what style of climber they are. Opening someone's profile should say their style and strongest skills first *(owner)*. Tapping the DNA unravels it to show every skill and how far it has come *(owner)*. A small version fills whenever the climber gains XP, so a send visibly moves something on any screen *(owner)*.

**Why now:** today's helix ties each style to one fixed grade and levels by raw send count, so it says little about the climber. It is also something only its owner can see.

## Goals

- A stranger reads a climber's style and top three skills without tapping.
- Every bar, link and label is traceable to real sends.
- Tagging takes two taps after a send and can always be skipped.
- XP gains show the same small animation wherever they happen.

**Not in this design:** setter tagging tools, ropes, comparing two climbers' DNA, drawn rewards, any change to territory or XP values.

**It fails if:** tagging slows logging; the DNA claims a skill the climber has not shown; the mini helix and the big one are read as the same measure; or the animation blocks Continue.

## Constraints

- Colours *(owner)*: terrain indigo, holds coral, movement yellow. Coral inside the helix does not mean rivals.
- Fluid but crisp, one identity. No climbing objects, no forced halftone, no playdoh strands *(owner)*.
- Light and Dark, 390 px and desktop, reduced motion, offline logging.
- XP and level show only after the server answers, as today.
- Plastic stays read-only, so tags live in VEKT.

## Approaches

| | What it was | Trade-off |
|---|---|---|
| **1. Quick tag after a send** | Terrain from the wall, one tap for hold, one for move, or skip | Works for every climb and climber. Depends on people tapping. **Owner picked this.** |
| 2. Setters tag every climb | Tags arrive with the set | Most accurate, but needs setters to adopt a tool first. Can override later. |
| 3. Guess from the wall only | No tapping | Holds and movement would be invented. |

For drawing the big DNA: a rendered Blender video cannot show a particular climber's skills, so it has to be drawn live *(call)*. The Blender renders are the target look. A phone will not match their texture fully, so a quick performance spike comes before that slice.

## 1. Skills

Three strands, six skills each. Each cord in a cable is one skill *(owner picked the cable look)*.

| Strand | Skills |
|---|---|
| Terrain | Slab, Vert, Dihedral, Arete, Overhang, Roof |
| Holds | Jug, Sidepull, Crimp, Pinch, Sloper, Pocket |
| Movement | Mantle, Drop knee, Heel hook, Toe hook, Compression, Dyno |

Today there are 30. The other 12 are handled when tags are read; stored tags are never rewritten *(call; the owner, as a setter, should check this list)*:

| Old | Becomes |
|---|---|
| Cave | Roof |
| Prow | Arete |
| Lip | Overhang |
| Gaston | Sidepull |
| Volume | Sloper |
| Deadpoint, Coordination | Dyno |
| Traverse, Undercling, Dual-tex, Smearing, Flagging | Kept in storage, not shown |

Coordination is a common modern style. If it deserves its own cord, it should replace Toe hook or Drop knee.

## 2. Levels

- **A skill's level is a grade:** three different climbs of that skill at V4 or harder make it V4 *(call, shown to the owner 2026-12-03, not objected to)*.
- The **thin tip** above the level is the hardest single send.
- The next step is counted in plain words: "Crimp: 2 of 3 sends to V5".
- With one or two sends there is a tip and no level: "2 of 3 sends to V2", where V2 is the easiest of those sends.
- A climb counts once, however often it is repeated. Ungraded climbs and ropes do not count.
- Late logs and sends without a check-in count for DNA, never for territory *(call)*. A skill's level and tip are capped at the climber's badge grade, which needs a check-in, so a home log cannot display V10 on a V5 climber *(call)*. Until check-in ships, the cap is the hardest counting send. With no such send yet, tags are kept and the DNA reads "Check in and send one climb to start your DNA".
- Removing a send recalculates everything. Levels can fall when a send is removed; they never fade with time.

## 3. Links

- The DNA's base pairs join two skills on **different strands**. One climb that has both earns the link.
- A link sits at the hardest climb that earned it, capped by the same badge grade.
- It connects only when both cords reach that height. Cord height includes the thin tip, so it always can.
- One half showing means one skill is started and no climb has joined the two yet. At most three unearned halves show, for the climber's strongest skills.
- One prompt points to a climb that is up now and has both: "Link crimp and heel hook: V4 on Arch 2". With no such climb, there is no prompt.
- Any cross-strand pair can be earned (108 possible). The drawing shows at most twelve, hardest first; the list shows all *(call)*.

## 4. What style of climber

Needs ten tagged sends. Before that: **"Still forming", "4 of 10 tagged sends"**.

1. The name is best terrain plus best hold: "Overhang crimper".
2. Best means highest level, then hardest tip, then more sends, then most recent send.
3. A best skill is a **clear lead** when it beats the next in its strand by a grade, or by three sends when the grades match *(call)*.
4. Only one clear: use it alone, "Crimper" or "Overhang climber". Neither clear: "All-rounder".
5. Movement replaces the hold when it is at least one grade above the next movement and level with the climber's best skill: "Overhang dynamic climber".

Ending words *(call)*: Crimper, Pincher, Jug climber, Sloper climber, Sidepull climber, Pocket climber; Mantle climber, Drop knee climber, Heel hook climber, Toe hook climber, Compression climber, Dynamic climber.

Below the name are the three highest skills with their grades. They can come from the same strand.

This replaces `computeArchetype` in `model.ts` and the per-style blurbs in `blurbs.ts` that no longer have a skill.

## 5. The profile

```
   Mat · V5 climber
   OVERHANG CRIMPER
   Crimp V5   Overhang V5   Heel hook V4
   [ DNA: tallest strand is the strongest, top three cords
     brightest, strongest link glows; turns slowly ]
   Level 4 [mini helix] 70 XP to Level 5
   ── Grade pyramid ──  ── Sessions ──
```

**This changes an earlier decision.** The one-game design says "The helix is not the centre of this screen" (owner, 2026-12-02). The owner's 2026-12-03 words make style and skills the first thing people learn, so the DNA moves to the top. Approving this design approves that change.

**Unravel.** Tap the DNA: the cables open into one bar per skill, grouped by strand, against a V-grade axis. Links become lines between bars. Tap a bar for level, next step and climbs. Tap again or press Back to wind it up. The axis runs to V8, or the climber's hardest if higher. The same information is available as a plain list to screen readers. Reduced motion: the bars fade in.

**Who can see it.** Anyone who can see the climber's name today: strangers when the name is shown, crewmates when it is private, nobody for deleted, held or blocked players. Viewers must be signed in *(call)*. A hidden climber shows no DNA. Climb names and dates are not sent to other viewers, only levels, tips, send counts and links.

## 6. Tagging after a send

```
   What did it use?
   Overhang, from the wall   change
   [Crimp] [Pinch] [Sloper] [More]
   [Heel hook] [Drop knee] [Dyno] [More]
                              Skip
```

- **The wall does not know its terrain yet.** An earlier message said it could be prefilled; that needs new data. Each wall piece gets one terrain (25 pieces at Silver Street). The owner, as a setter, can fill these in. Until a piece has one, the screen asks a third optional row.
- One hold and one movement at most. Either can be left empty. Each tap saves; Continue never waits. Saves queue offline with the send.
- The suggestions are the climb's common tags, then this climber's usual ones.
- A batch shows one climb at a time, hardest first, and "2 more to tag". A climb already tagged is not asked again. A repeat is not asked unless untagged.
- Tagging pays no XP.
- **Scouting merges in:** when the send is eligible, the same taps become the scouting vote, with the grade question above them. It still pays scouting XP, with the same five-person window. The vote carries the hold and movement (two styles, today's limit) and the grade answer; terrain is not voted on. It is sent only by "Send scout", because a vote is paid and cannot be changed. Continue saves the tags and sends no vote.

**Whose tag counts,** per climb and strand: setter's tag, when that exists; your own; the crowd's, when at least three agree; for terrain, the wall's. Your own counts for you even after five people have tagged it. The setter overrides later *(owner)*.

## 7. The mini helix

Mock: `docs/screenshots/helix-mini/` (Light and Dark, stills and video).

**What it means:** the mini helix is **level progress**. Its fill is XP toward the next level. The big DNA is **skills**. Filling the mini by skills would leave most sends moving nothing, because most sends do not change a skill's level.

**It looks like a small copy of the Blender DNA** *(owner, 2026-12-03: "a mini version of what we created in Blender, not a 2D animation")*. As it fills, the coloured cables grow up the helix over a thin pale guide, it turns one full turn, and base pairs close between strands as the cables pass them. Skill events (a tag, a new link) show as text beside it, not on it: the frames are the same for every climber *(call)*.

It replaces the level bar on the after-logging sheet, so one thing shows one number *(call)*.

| Event | What it does | Time |
|---|---|---|
| XP earned | Colour rises to the new height while it turns, and the XP counts up | 0.9 s |
| A new link | The line "Crimp and heel hook linked at V4" | with the sheet |
| Level reached | Fills, glows once, turns once, empties to the remainder; "Level 5" | 1.7 s |
| XP on another screen | A small banner drops in, fills, leaves: "+40 XP held at the cutoff" | 3.5 s |
| Skill level gained | The line "Crimp is now V5" beside it; no extra fill | with the sheet |

- **Where:** after-logging sheet (104 px), level-up (200 px), XP banner (48 px), level row on You (48 px). Not in the tab bar, Divisions rows or Feed rows: below 32 px it is a smudge, not a gauge *(call)*. The division chip stays on the after-logging sheet as it is.
- **Nothing moves** for a repeat, a zero or capped payment, an unsynced log or a failed log. A queued log plays when the server answers, if its sheet is still open; otherwise as a banner.
- Several payments waiting together become one banner with the sum. A payment is announced once per account and device. It reads the XP ledger; the inbox's own seen marker is untouched. Payments made before the feature ships, and those already shown on the sheet, are never announced. The banner waits for an open sheet and never covers a button.
- Crossing more than one level plays one fill and shows the final level.
- Continue works during every animation.
- At 10 percent or less the fill is drawn at 10 percent, so the colours show; the number beside it is exact. Nothing smaller than 48 px.
- **How it is made** *(call)*: pre-rendered in Blender (`docs/screenshots/helix-blender/mini3d.py`), not drawn live. Because the mini shows only level progress, every climber's frames are identical, so rendering once gives the exact Blender look at no cost on a phone. 101 fill frames (0 to 100 percent, one turn) plus 35 frames of one spin at full, per theme, as WebP. The mock's frames are 3.4 MB per theme, too heavy for a phone; the build must get them under about 600 KB (smaller size, fewer frames, or a video), loaded after the sheet opens. A fill plays the frames between the old and new percentage; level-up plays to 100, spins, then cuts to the remainder. A level's colours or materials can change later by re-rendering. Live three.js would be needed only if the mini had to show each climber's own skills; it does not load three.js. Reduced motion: it shows the final frame. The text is the accessible announcement; the drawing is hidden from screen readers.

## 8. Data

| What | Shape |
|---|---|
| Own tags | one row per player and climb: terrain, hold, movement (each optional), time. Writing again replaces it. |
| Piece terrain | one terrain per wall piece, per gym, as gym data |
| DNA | computed from sends and tags on read; not stored |
| XP announcements | XP payments newer than a cursor, with kind and amount; cursor kept per device |

- `PUT /api/climbs/:id/tag`: needs an accepted send of that climb by the player, counting or not. Rejects a style in the wrong strand.
- `GET /api/me/dna` and `GET /api/players/:id/dna`: the same shape; the second passes through the name rules in `names.ts` plus blocks, returns 404 when hidden, and leaves out climbs and dates. There is no public player route today.
- Existing scout votes count as the voter's own tags. A voter's two styles in one strand: the first listed is used.
- Scouting's schema, lock and pay stay as they are (`ScoutVoteSchema` takes two styles; accurate pay compares grade only). DNA reads the first locked style in each strand.
- `GET /api/me/profile` limits styles to territory sends. DNA must not reuse that filter.
- Account export and deletion include tags.

## Words

| On screen | Replaces |
|---|---|
| Skill (crimp, roof, dyno) | "style" for a single trait; code may keep `StyleId` |
| Style ("Overhang crimper") | "archetype" |
| DNA | "helix" and "mastery" on screen |
| Link | unnamed edges |
| Tag | nothing new on screen; the question is "What did it use?" |

Scout keeps its name.

## 9. Order and ownership

1. **Mini helix on the after-logging sheet.** Uses existing XP data.
2. **Tags:** table, route, piece terrain, the tag step, scouting merged.
3. **DNA rules and You:** calculation, style name, closed DNA, unravel. Starts with the phone performance spike.
4. **Other people's DNA:** public route, opening it from a name in Divisions and Feed.
5. **XP banner and remaining small placements.**

Slices 1 and 2 touch the after-logging sheet, which two sessions hold: the identity pass (commit 845f0e1) and check-in and payoff (branch `claude/check-in-payoff`). **One of them has to own it before slice 1 starts.** Slice 3 meets the one-game plan's slice 4 (You) and should be built with it. The uncommitted phone helix fixes on `claude/helix-day-one` stay useful until slice 3 replaces that view.

Each slice is clicked through at 390 px and desktop, Light and Dark, with screenshots, before the next.

## Checks that must pass

- Two V4 crimps and one V5: level V4, tip V5. Three repeats of one climb: no level.
- Ten home-logged V9s by a V5 climber: nothing above V5.
- Same pair of strands on two climbs: no link from separate climbs; one climb with both links them.
- Private name: stranger gets 404, crewmate gets DNA, blocked player gets 404.
- Skip, offline tag, and tag after five others all behave as written.
- +0, repeat, capped, queued, failed, one level and two levels each show the right mini helix.

## Left to the builder

Table and route names, how the strokes are drawn, easing, the order of suggested chips, how tags join the offline queue, test layout.
