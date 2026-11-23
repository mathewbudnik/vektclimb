# Feel and function: what VEKT keeps, changes and adds (design)

Status: draft, 2026-11-23. Not approved. Lines marked **Check** need the owner's call.

Evidence base: `reports/VEKT proven game patterns.md` and its notes in `research_notes/VEKT proven game patterns/`. Evidence tags in this doc follow the report: **P** peer-reviewed, **C** company-reported, **A** anecdote or journalism, **I** my inference.

## Intent

The owner feels the app doesn't play the way it should: the style ribbon is wrong, and the game feel isn't there. They asked for a design modelled on what has been shown to work elsewhere, turned into VEKT's own style, not on taste alone.

The research changes where the effort goes. The documented wins aren't more celebration, badges or bars. They are:

- counting rules: one send counts, and caps stop grinders;
- a visible next gap after every log;
- a loss that keeps a record and shows the way back;
- small crews with additive credit;
- an identity label that arrives on a schedule.

All of these print as sentences, numbers and solid colour, so they fit the identity better than generic game furniture. Game feel has the thinnest evidence, so it comes last and is tuned on top of rules that are already right.

## What the research says VEKT already does right

These stay. The spec only names them so nobody "fixes" them:

- **Holding by presence, not peak.** A wall goes to whoever sends there most in their tier, as in Strava Local Legend (C).
- **Tier brackets as newcomer protection.** Four tiers, the same idea as gym league divisions and Orna brackets (C).
- **Auto-promotion after logging above your tier.** This is the `placement` config: the 4th send above your band within 60 days, the same rule Kaya uses against sandbagging (C).
- **Gradual fade, with shields.** `fadePerDay` 0.1 and `shieldHours` 96, as in the Pokémon GO 2017 rework (C) and Ingress decay (A).
- **A monthly reset in the gym's timezone.** The fresh-start effect (P).
- **Weekly-or-slower rhythm and no loot.** The progression spec already rules out daily streaks and random rewards (P, C).
- **The race sentence on MAP.** `race.ts`, e.g. "three more takes it": this already is the goal-gradient gap (P).

## Goals

1. Every log ends on the next gap, in one sentence, inside the payoff.
2. Territory can't be hoarded or ground out: there are visible caps, and losing a wall shows the way back.
3. PROFILE shows each player's edge and gap per style, and it replaces the share-of-sends ribbon.
4. Progress is open-ended: uncapped levels gated by marks (specific firsts), plus a monthly track that resets with the board.
5. CREW credit is additive and visible the moment you log.
6. The feel pass comes last. It is a scaled, deterministic feedback recipe for log, take and lose, in print style.

## Non-goals

- New screens. The five screens stay: MAP, the log moment, STACK, PROFILE and CREW.
- Changing how points are counted (`points`, `bank`). The caps sit on top of points.
- Notifications. VEKT isn't an installed PWA yet, so push notifications are out.
- Witness and the collection. They stay as the progression spec planned them, and this spec only fixes their place in the log moment.

## Anti-goals

- Celebration that doesn't scale with rarity. The same fanfare on every log goes stale (C: Apple HIG, Duolingo practice).
- Any variable-ratio or random reward (deceptive-design literature).
- Copy that names the person who took your wall, or that opens with what you lost (P: Barasch on failure messaging).
- Public pressure on 13–17 year olds: streaks and crew contribution are private by default (qualitative Snapchat research).
- The banned tells: chips, bars, meters, radar charts, mono labels, `//`.

## Approaches

1. **Rules first, feel last (recommended and chosen).** Change the counting rules and the copy first, then PROFILE and CREW, then do one feel pass across the screens. This follows where the evidence is strong (rules, gaps) before where it is weak (feel). It costs that the app won't look much livelier until the last phase.
2. **Feel first.** Juice the existing rules now with GSAP plugins and a stamp animation. This is fast and visible, but it polishes rules the research says need changing, so parts would be redone.
3. **Rebuild.** Start the screens over from the report's flows. This throws away the reviewed MAP flow and the identity pass, when the research says most of MAP's rules are already right.

## Design

### 1. Counting rules (engine and worker)

- **Daily cap per wall.** At most **N counted sends per player per wall per gym day**. Sends past the cap still log, with history and XP, but add no territory points. **Check:** N = 3, as a proposal, because no source gives a value (A: Kaya interval caps, the Mountain Project rollback). The cap is shown in words, never applied silently: "That's 3 today on Arch; more sends still count for you, not for the wall."
- **Cap on walls held per player per tier.** A player holds at most **M walls in one tier**. When they would take one more, it stays with the next player and the sentence says why. **Check:** M = 5. Hoarding killed Pokémon GO's first gym system (A). The cap value is not sourced.
- **Crew breadth.** For area and gym totals, each member's walls beyond **K** count at half. This makes the size of the crew decide, not one star member. **Check:** K = 4 (I).
- **Lifetime record.** Months held per wall and per tier are stored permanently and survive the monthly reset (C: Clash Royale partial resets, Riot permanent marks).
- **The builder must verify** whether repeat sends of the same climb in the same set already add points. If they do, the daily cap is the only guard on repeats, so it must apply to repeats too.

### 2. The log moment

Today: tap a wall, the sheet opens, tap "Log" on a climb, then `Payoff` and the GSAP `playLog` reaction run. That is already one tap per send. Keep it, and add:

1. **Instant mark.** The climb's row and the wall ink within one frame, with no wait on the network. The local queue already reconciles afterwards. Nielsen's 0.1 s limit.
2. **A stamp, scaled by what happened.** There are three outcomes, and each gets its own level of motion:
   - **Counted** (adds to a race you aren't winning yet): a small cobalt stamp on the row, with a 1–2 px registration offset that settles, about 250 ms.
   - **Took the wall:** the existing flood and wave on MAP (`logReaction.ts`), plus the stamp.
   - **Capped:** no stamp, only the sentence.
   Durations are proposals to tune.
3. **The gap sentence** closes the payoff. It reuses `race.ts`. Examples:
   - "Two more V4 sends to hold Arch."
   - "You hold Arch; Ana is one behind."
   - "That's 3 today on Arch; more still count for you."
   One sentence, never a bar.
4. **Crew line**, when the send moved the crew: "That moved Low Tide to 7 walls." (C: peer visibility beats kudos.)
5. **Optional follow-ups, after the moment.** "Saw it" (witness) and "What was it mostly?" (style vote) are offered under the sentence, never required. A send without them counts fully.
6. **Undo** stays one tap. A repeat send is one tap.

### 3. MAP

The current map stays. Changes:

- **Losing a wall.** On your next visit after a loss, the lost wall prints with a quiet vermilion overprint that is misregistered by 1–2 px and then locks. The sheet leads with the way back: "Arch went to vermilion. Two sends takes it back." The sheet never names who took it on the loss line; the standings below still list names as today.
- **Caps in the race sentence.** When the holder is at the per-tier cap, or you are at the daily cap, the sentence says so (see §1).
- **Month start.** The first-day state already exists (`12-map-states-first-day`). Add one line from the record: "Last month you held 4 walls in Core."

### 4. STACK

STACK keeps the exploded planes. The research found nothing on an exploded multi-plane view, so this section is all inference (I).

- The focused-tier sentence gains the cap and the record: "In Core you and your crew hold 6 of the walls; Mara holds 5, the most one climber can."
- **Check:** STACK goes on the pilot list as a screen to watch. If players don't open it, fold its sentence into MAP's tier selector.

### 5. PROFILE: the edge replaces the ribbon

The ribbon showed your share of sends per style. A share says what you climb most, not how good you are or what to work on. Visualisation practitioners advise against share-of-total views (A), climbers ask for per-style grade pyramids (A), and coaches frame weaknesses as an "antistyle" to train (A).

- **Edge rows.** One row per style: the style name, then your best clean grade in that style beside your overall best. For example: "Slab V2, two behind your best", "Overhang V4, your best". The name is in Hanken, the grade is the number, and the gap is in words. Each row sits on a halftone solid whose density shows how close it is to your best, in print style, not a bar. **Check:** the row solid is the one graphic. If it reads as a bar, drop it and keep text only.
- **The next goal**, as one sentence under the rows: "Slab is your antistyle. A V3 slab closes the gap." This lines up with the weekly weakness challenge in the progression spec.
- **Monthly label.** On the first visit of a month, PROFILE opens on a one-line reveal: "Last month you climbed like a compression climber." It comes from a small fixed vocabulary, one per dominant style plus "all-rounder", changes each month, and has one line on what would change it. It is never a permanent tag (P: Mueller & Dweck on ability labels).
- **Marks and levels.** Levels are uncapped. A mark is a specific first, e.g. "First V5 on overhang", "Held a wall three months running". Marks are listed plainly with dates. The existing XP stays as the volume layer. Titles name their depth: "Crimp edge, V5, three times" (C: Riot mastery redesign; A: Destiny gilding complaints).
- **Monthly track.** "This month: 3 of 5 sends in your antistyle." It resets with the board. Nothing decays from the permanent record (C: Rocket League best-in-season).
- **Weekly streak, private.** It shows only on your own PROFILE, as a sentence: "Climbed 3 weeks running." It has a built-in pause and no loss screen (P: Barasch; C: Duolingo Weekend Amulet, Apple pause).
- **Dependency:** edge rows need style tags. Setter tagging and the player style vote from the progression spec (§2) come first. Until then PROFILE shows: "Styles appear once climbs here are tagged."

### 6. CREW

- **Size.** `CREW_MAX_MEMBERS` is 8 today. **Check:** lower it to 6 (C: Duolingo's cap of 5; A: guild cohesion to about 10). Existing crews over the limit keep their members.
- **Additive credit.** Roster rows already say "Sam, 3 walls". Add a line about what each member added this month, e.g. "Sam added Arch and Zone 10." No bottom of a ranking, no sorting by weakest member.
- **The replay opens on gains.** "Since your last visit, Low Tide took Arch and holds 7 walls." Losses come after, in the same plain style.
- **Reactions** stay one-tap and never ask for a reply.
- **A month goal.** It is set by the crew, ends at the reset, and is stated as a sentence: "Low Tide's goal: hold all of Zones 6–12 by 30 November." **Check** (I).

### 7. The feel pass (last)

**Libraries.** VEKT already runs GSAP 3.15. Since 2025 all of GSAP's plugins are free, and the feel pass uses four of them:

| Plugin | Use | Where |
|---|---|---|
| `DrawSVGPlugin` | Ink a wall's outline in as it's taken. Draw the lost-wall overprint. | MAP, STACK |
| `MorphSVGPlugin` | Morph a held solid between tier shapes when STACK refocuses. | STACK |
| `Flip` | The sheet and rows moving between states without layout jumps. | Wall sheet, PROFILE rows |
| `CustomEase` | One "press" ease (fast in, a small overshoot, settle) shared by every stamp. | Everywhere |

`SplitText` is not used. Letter-by-letter reveals are a stock tell.

The other three repos the owner shared are not used. The reasons are in the Decisions section below.

**Recipe** (all durations are proposals to tune; per-layer timings were not sourced):

- **Acknowledge:** the row inks within one frame.
- **Stamp:** about 250 ms on the press ease.
- **Take:** the outline draws in (about 400 ms), the flood follows, then the existing wave.
- **Lose:** the overprint draws in at about 600 ms. It is slow on purpose, and plays only on the next visit, never mid-session as a jump scare.

**Rules:**
- Animate only transform, opacity and stroke-dashoffset.
- No animated SVG filters (A: feTurbulence lags on iOS Safari).
- Under reduced motion, keep the ink-in and the sentence and drop everything else.
- Haptics are out until checked on an iPhone. The research says iOS Safari likely doesn't expose vibration (I).

## Measurement

Every rule change ships with a way to tell whether it worked. Log these events locally to D1:

- `log`
- `log_capped`
- `wall_taken`
- `wall_lost`
- `profile_open`
- `stack_open`
- `replay_open`

The pilot then reads D7 and D14 return for players before and after each change. There is one guardrail: if logs per active player fall, the change is reverted.

**Check:** this is first-party analytics only, with no third-party tracker. That needs a line in the privacy copy for the 13+ audience.

## Build order

1. Counting rules: daily cap, per-tier cap, crew breadth, lifetime record, and the events. This is engine and worker work, test-first.
2. The log moment: gap sentence, crew line, three-level stamp, cap copy.
3. MAP: loss and way-back, cap copy, month-start record line. STACK sentence.
4. Style tags (setter and player vote, from the progression spec), then the PROFILE edge, label, marks, track and weekly streak.
5. CREW: size, additive credit, gains-first replay, month goal.
6. The feel pass, with the GSAP plugins.

Pilot Tasks 17–19 (sync, Kaya flag-off, demo seed and quality) are independent. They can run before step 1 or alongside it, because the demo seed is how the cap values get tested.

## Decisions on the repos the owner shared

- **GSAP: keep, and widen.** It is already the motion engine. The plugins in §7 cover inking, morphing and stable layout, which are the three things the flows need.
- **Lenis (smooth scroll): drop.** VEKT's screens are a fixed map plus sheets, not long scrolling pages. On phones Lenis leaves touch scrolling native by default, so it would add weight for desktop only. Smooth-scroll hijacking also reads as a marketing-site tell.
- **Vanta (animated WebGL backgrounds): drop.** It pulls in three.js, which costs about 150 KB or more and breaks the 250 KB first-route budget. It runs a full-screen WebGL loop on a phone at the wall. Its looks (waves, fog, birds, net) are the generic landing-page aesthetic the identity rules out. The print grain VEKT needs is already a static paper texture.
- **React Bits: reference only.** It is a copy-paste catalogue of animated components. Most of its text and background effects (shiny, gradient, glitch and aurora text, particles, cursor trails) are exactly the tells the owner named. One or two ideas, a count-up number and a noise overlay, might be worth rewriting in GSAP if the feel pass needs them. Its licence is MIT with a Commons Clause, so check it before copying any code.

## Settled after the builder check (my calls)

A builder read this spec and asked 16 questions. These are my answers. Each one is my call, and the owner can overturn any of them.

**Counting rules**
- **Gym day.** A gym day runs in the gym's timezone (`gyms.timezone`) and cuts over at **04:00**, so a late session counts as one day. Weeks start on Monday in the same timezone.
- **Daily cap.** The cap is per player per wall, across all climbs on that wall. A capped send still counts for history, XP, placement (the 4th-send-above-band rule) and set banking. It adds no wall points.
- **Per-tier cap.** A capped player keeps accruing points. They hold the M walls where their lead is largest. Each other wall goes to the top player who isn't capped. If nobody qualifies, the current hold-on-tie rule decides. Holds are recomputed live, so the cap applies at the first recount after deploy.
- **Crew breadth.** Breadth changes crew, area and gym totals only, never who holds a wall. K counts per member across all tiers. Each member's walls are ranked by their live points, and the top K count in full.
- **Lifetime record.** At each month end, a `held_months` row (gym, wall, tier, player, month) is written for each wall's holder. There is no backfill, because the pilot isn't live. A wall counts as "held" when it's held at month end.

**The log moment**
- **Outcomes.** The stamp's level comes from the server's answer, never guessed in advance:
  - *took:* you became the holder of that wall in the tier the send counted in;
  - *counted:* points were added but you aren't the holder, and a tie stays with the holder;
  - *capped:* the send doesn't count for the wall (daily cap, unverified location or offline).
- **Instant mark.** The row inks immediately as *sent*, which is history and always true. The stamp and the sentence wait for the server, as the log reaction already does since MAP Task 7. While offline, the sentence reads: "Saved. It counts once you're back online."
- **Loss.** Losses are detected with the existing since-last-visit replay (the visit timestamp is already stored). Several losses become one sentence, e.g. "You lost 2 walls; Arch is closest, two sends takes it back."

**PROFILE**
- **Edge rows.** Every logged send counts as clean. A climb with two style tags counts for both. A style row appears after 3 tagged sends in that style.
- **Monthly label.** The label is your most-sent style that month, if it has at least 40% of your tagged sends. Otherwise, or on a tie, the label is "all-rounder".
- **Levels.** Levels stay on today's XP formula, which is already uncapped. "Gated by marks" is dropped. Marks are a permanent record, not a gate.
- **Marks at launch.** Three fixed families:
  - first send of each grade in each style;
  - holding a wall at month end for 1, 3 and 6 months;
  - first wall taken in each tier.
- **Weekly streak.** A week counts when you log at least one location-checked send that week. Each 4 weeks earns one automatic grace week, and the streak has no manual pause.
- **Style tags.** Step 4 includes building setter tagging and the player style vote from the progression spec. They aren't a separate dependency.

**CREW**
- **Size limit.** If the limit is lowered, crews already over it keep their members. They can't take new joins until they're under the limit, and a pending invite then fails with "Low Tide is full."
- **Month goal.** The month goal is out of version 1. It stays a Check, and it gets its own short spec if the owner wants it.

**Measurement**
- **Events table.** An `events` table holds id, user_id (VEKT's internal id, no email or name), kind, at and wall_id. Rows are kept for 180 days.
- **D7/D14.** A SQL script in `tools/` computes D7 and D14 return. There's no dashboard page.
- **Check values.** Every Check value is built as a constant in `GymConfig`, so changing one never needs code. The only Check that blocks work is the month goal, which is now out.

## Open Checks (owner)

1. Daily cap N = 3 counted sends per wall.
2. Per-tier cap M = 5 walls per climber.
3. Crew breadth K = 4, and the crew size limit lowered from 8 to 6.
4. The halftone solid on PROFILE edge rows, or text only.
5. STACK on the pilot watch list, and folded into MAP if it's unused.
6. Crew month goals (out of version 1 unless you want them).
7. First-party analytics, and the privacy line for it.
8. The monthly label vocabulary: five style names plus "all-rounder".

## Left to the builder

- Exact copy within the patterns above.
- Animation durations within the recipe.
- Where the cap counters live in the schema.
- The test fixtures for each rule.
