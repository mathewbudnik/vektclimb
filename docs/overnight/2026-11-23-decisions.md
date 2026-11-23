# Overnight run: decisions to check

All work is on branch `map-flow`, in the worktree `.claude/worktrees/map-flow`. Nothing is pushed, merged into `pilot`, deployed, or migrated on remote D1. Those all wait for your yes.

Each entry says what I decided, why, and what it costs if it's wrong. The most important ones are marked **Check**.

## Order of work

1. Floor-zones plan, Tasks 1–5. It's a prerequisite for MAP.
2. Review of pilot Task 16 (crew). It was committed without its review.
3. MAP flow plan, Tasks 3–9 (Tasks 1–2 are done).
4. Pilot plan Tasks 17–19: sync pipeline, Kaya link (flag off), demo seed and quality passes. No deploy.
5. Audit of the Gemini assets, a self-check of every screen in the browser, then a spec for what the app still lacks, built where it's clear.

## Decisions

- **Check: I committed the crew work on `pilot` (`390eb27`) at your request.** I left out `apps/web/public/tex/`, because no code uses those textures yet. That work was pilot Task 16, and its review never ran. I'm reviewing it on `map-flow` now and will fix anything the review finds there.
- **Each task is committed on `map-flow`.** Both plans say "stage, don't commit", but the subagent-driven method needs commits so each task can be reviewed. If this is wrong, the branch can be squashed.
- **Check: no deploys and no remote D1 migrations overnight.** Migration `0008` (wall zones), the MAP-flow migration and the SST zones import (`npm run zones:import -- … --apply`) are all waiting for you.
- **The SST floor snapshots (`zones.json`, `floor.json`) are committed on the branch.** The e2e fixture regeneration needs them.
- **Check: an Arch wall's top no longer draws over everything in that wall.** It now draws just after its own sides, so a rib standing in front of a block covers that block's top. The approved sketch drew tops over everything. The reviewer judged the new order more correct. Change it back if the Arch looks wrong.
- **The view rotates about the frame centre (500, 300) instead of the sketch's (511, 328).** The difference is a translation, and the camera absorbs it.

## Progression follow-up (from your friend's notes)

The draft design is `docs/superpowers/specs/2026-11-23-progression-witness-design.md`, and the raw notes are in `docs/ideas/`. I'll build it only after the planned work, and only the parts that aren't marked Check.

- **Check: competition is the core, progression feeds it.** That's my answer to your friend's "pick one".
- **Check: witnesses add a shiny card and XP; a solo send isn't worth less.** Cutting solo points would punish exactly the solo climbers your friend was worried about, and it would change the tested territory maths. The location check already proves presence.
- **Check: no video logs.** VEKT allows players from 13, and storing videos of minors is a privacy and moderation load the pilot can't carry.
- **No radar chart.** The style ribbon already shows the five styles, and a radar chart is a generic-dashboard tell. A plain sentence names your weakest style instead.
- **Guess the Grade and Read the Beta are deferred.** They need climb photos, and Plastic's photos belong to the gym.
- **Check: style tags come from setters first, player votes second.** Is there a setter at SST willing to tag?

## MAP build

- **The halftone dots on walls stay the same size on screen at every zoom**, like a real print screen. Scaled dots blurred into a pale grey wash when zoomed out, which lost the cobalt and vermilion you approved.
- **Check: the gym TV colours every held wall cobalt, and contested walls in both inks.** The TV has no "you", so it can't use the you/someone-else colours. This keeps how the TV looked before.
- **The map now opens framed on the walls, not the floor.** The Arch was half off-screen.
- **The black hover box ("ZONE 10 // —") is gone.** Hovering a wall now shows its name as plain text.
- **Check: while you twist the map, walls draw as flat colour, and the printed dots return when it settles.** On a slowed-down phone profile, the printed dots on about 1,300 wall faces can't redraw 60 times a second while turning. Panning and zooming keep the full print. If turning still feels janky on a real phone, the next step is drawing the map on a canvas instead of SVG.
- **Tapping a wall glides the camera to it (half a second) and fades the other walls to about a third.** A quiet sheet says who holds it and how many sends take it, in one sentence: "Ana holds it with 5 sends. You have 3; three more takes it, since a tie stays with Ana."
- **Check: the wall sheet's lines for a fresh or stripped wall are my wording.** "Fresh set, broken in 3 of 10." and "Stripped for a new set." The spec didn't give copy for them.
- **Check: the sheet lists only your tier's climbs.** Climbs in other tiers show as "10 more in other tiers" and can't be logged from that sheet. This follows the spec. Say if you want them reachable.
- **Logging from the sheet still marks climbs, then saves them together.** Tapping Log once marks Sent, twice marks Flash, and "Log N" at the bottom saves. That keeps flash scoring working. Task 7 (the log reaction) may move to one tap per climb.
- **The vermilion holder name is a little under the accessible contrast for small text (about 3.6:1).** It's semibold, which helps. If it reads weak on a phone in the gym, the fix is a slightly darker vermilion for text only.
- **I'm stripping the drafting chrome from MAP first.** That covers the boxed tier tabs, the `//` labels, the coordinate readout and the black label boxes. The crosshairs, the "VEKT // SST" slug and the big Archivo title sit in the frame every screen shares, so they go in one app-wide pass after the MAP plan. That pass also covers the `//` labels on PROFILE, CREW and the TV.
- **Check: areas need real names.** The snapshot names each area by joining its wall names ("Zone 6 / Zone 7 / …"). Until you name them ("Middle island" and so on), the map shows a range such as "Zones 6–12".
- **MAP now shows who holds each area and the whole gym, for your tier and month.** With nothing selected, the sheet reads, for example, "Ana holds the gym with 6 walls to your crew's 5. Two more walls takes it. 7 days left." Tapping an area glides to it and lists its walls.
- **Crews show by their crew name** ("Low Tide holds the gym…") rather than "Ana's crew". Crews have names, and the name reads better.
- **Check: the month runs on the gym's own time zone column.** The SST seed sets it to `America/Chicago`. Momentum Silver Street is in Salt Lake City, which is Mountain time, so the seed value looks wrong. Confirm SST's zone before launch, because the month rollover depends on it.
- **MAP has loading, first-day and offline states.** The floor draws first and the walls rise onto it. On the 1st of the month the sheet says the month has started and every wall is open, and lists the walls with the newest climbs. When the app can't reach VEKT, the walls dim and every sheet says when the map is from, with a "Try again" link.
- **Check: with no saved map at all, the offline line is "Can't reach VEKT. Check your connection and try again."** The spec's line ("This is the map from 8:14 pm…") isn't true when there's no map.
- **"New this week" counts climbs on walls whose set went up in the last 7 days.** Climbs don't carry their own date, so a wall reset 6 days ago counts all its climbs.
- **The SST floor plan is bundled into the app (about 3 kB gzipped).** It's what the map shows on a first visit with no connection. Each new gym will need its own.
- **The vermilion holder name on a wall sheet is the only text colour below small-text contrast.** If it reads weak in the gym, darken it for text.

## Final review of the branch

- **Check: vermilion text is a shade darker than the vermilion ink.** Names and counts in vermilion were too faint to read as small text (about 3.6:1). Text now uses a darker vermilion with at least 4.5:1 contrast. Wall fills and dots keep the bright #E84A27. If you'd rather keep one red everywhere, it's a single token to revert.
- **The small square next to a wall's label now matches the wall's colour.** It used to be cobalt even on a wall someone else held.
- **Deploy order when you're ready:** run D1 migrations `0008` and `0009` on remote, deploy the worker, then `npm run zones:import -- … --apply` and `npm run mapflow:import -- … --apply`. Deploying the worker before migrating would make `/api/gyms/:slug` fail. Nothing has been run on remote.

## Every ruling I made (from the build ledgers, in order)

These are all the calls I made on your behalf while building the floor zones and the MAP flow. Each one says what it costs if I got it wrong.

- commit per task on map-flow branch (owner chose SDD) instead of "stage, don't commit" — cost if wrong: squash.
- crew work is now committed (390eb27), so the "0007 uncommitted / leave crew files alone" constraints are moot; files may be edited where the task requires — cost: none.
- never run db:migrate:remote or zones:import --apply (production) — owner's yes needed; stop condition.
- commit data/snapshots zones+floor JSON to branch (76be584) — fixture regen and map-flow T3 need them tracked — cost: none.
- final whole-branch review deferred to the end of the map-flow plan (same branch, one Opus-tier review covers both) — cost: later discovery of cross-task issues.
- run Tasks 1–2 now (engine + geometry only; neither prerequisite touches them); stop before Task 3 and ask owner — Task 3+ edit files the uncommitted work owns — cost if wrong: a rebase of 2 small commits.
- implementers commit per task on branch map-flow (worktree only, never pushed/merged) — SDD review packages need commits; plan's "stage" wording predates execution choice — cost if wrong: squash/reset of the branch.
- migration number is next free (0009).
- print halftone screens counter-scale with zoom (fixed on-screen dot size, like print and like the existing zone dither) — sketch looked right only at its own scale — cost: zoomed-in walls look finer-grained than a scaled sketch.
- TV viewer mode — held = cobalt, contested = both (previous TV behaviour) — no "you" on a TV — cost: TV can't tell holders apart (same as before).
- hovered wall's faces get edge 1.25 (lift trick) since dense layer has no headroom — restores floor-plan spec's face emphasis — carried into T5 dispatch.
- LOD — flat equivalent tones while twisting, print screens restore on settle — SVG paint of ~1300 patterned masked polygons is the floor; canvas renderer is the follow-up if field tests jank — cost: brief look change mid-turn.
- add Task 6b "MAP chrome" after T6 — remove remaining MAP tells the plan never assigned (boxed BASE/CORE/PRIME/APEX strip → plain text tabs; `//` + mono readout "X 0456 Y 0328 // 1:0.50"; frame crosshairs; wall tags/focus label `//` e.g. "ARCH // BASE 55% CONTESTED") — Global Constraints ban them on MAP but no task owned them — cost: one extra task.
- T6b scope = MAP-owned chrome only; shared Frame (crosshairs, VEKT // SST slug, Archivo title) + Profile/TV/Crew // labels go to an app-wide identity pass after T9 — Frame is shared by all screens — cost: crosshairs persist on MAP until then.
- batch save from the sheet fires ONE reaction per wall, band colour = hold colour of the highest-points climb in the batch (flash first) — sheet keeps batch logging from T6 — cost: other climbs' colours not shown.
- fold sheet-stale-after-save (review (b)) into T7 fix round 1 — one live refetch after the POST settles fixes both the sheet sentence and I1's flood retirement — cost: one extra refetch per save.
- area display name = region name unless it's the auto-joined "Zone 6 / Zone 7 / …" form, then "Zones 6–12" (single wall-name prefix + numeric range; if not all "Zone N", first name + " and N more") — snapshot names are joined wall names, spec wants "Middle island" — cost: owner must name areas for real (Check).
- controller re-reviewed T7 round 3 inline instead of a subagent — 7-line test-only diff — cost: none likely.
- month time zone = gyms.timezone (NOT NULL column, SST seed America/Chicago) — brief's config_json.timeZone/London was a plan defect; the column is the gym's real zone — cost: one fix-round item.
- side names use crew names ("Low Tide holds the gym…") rather than "<name>'s crew" — crews have names; reads better — cost: copy change if owner prefers.
- number words in area/gym sentences ("two are open") follow the brief's example copy, which overrides my earlier "N more only" ruling; row summaries keep digits — spec copy is binding over controller ruling — cost: none.
- fold minor 7 (daysLeft calendar days in gym zone) into round 1 since the zone is being plumbed anyway. Minors 9 ("1 yours"), 10 (test oddity) deferred.
- T9 "bundled gym floor" = bundle the SST floor snapshot data (floorLines + zones) into the web build as the no-cache fallback; also remove map-plotting-grid/scan drafting bg (6b deferred minor) since T9 replaces those panels — single-gym pilot — cost: per-gym bundle later.
- final whole-branch review on Sonnet (not most-capable) — owner said subagents implement/review on Haiku/Sonnet only, which overrides the skill default — cost: a subtler cross-task bug may slip; Opus controller spot-checks the riskiest areas.
- a socket message clearing live.failed is intended — the socket is live data, so a live socket means the map is current — cost: none.
- final review split into two Sonnet reviewers (server / web) — 960KB diff too large for one read — cost: a cross-boundary bug both miss; controller compares both reports.
- include Task 2 geometry test strengthening (angles beyond π/4, non-tautological sort, buried indices, CCW/concave case, zero-length rib guard) in the final fix wave — ledger flagged likely-before-merge, no final reviewer covered packages/geometry — cost: one more item in the wave.
- text-only vermilion token darkened to ≥4.5:1 on paper (fills/halftone keep #E84A27) — AA for 13-15px text; spot ink stays for solids — cost: owner may prefer the brighter red (Check).
- final fix wave = web (a)(b) I1-I4 + minors 5,6,8,10 + flake waits; server minors 1,2; T2 geometry tests + zero-length rib guard. Leave: web minors 7,9; other deferreds per reviewers' triage.

## Left for later

- `log-shots.spec.ts` (opt-in `SHOTS=1`, the 04-log screenshots) has been stale since the wall sheet changed to tier-only batch logging. Not in the default suite.
- MAP is clean of the drafting look now, but the shared frame (crosshairs, "VEKT // SST", the big Archivo titles) and the `//` labels on STACK, PROFILE, CREW and the TV are still there. They're next, in an app-wide identity pass.
- Minor, deferred: "1 yours" copy, Firefox/WebKit text-halo check, StrictMode double load-in (dev only), the offline time has no day.

## Identity pass (after the MAP plan)

I checked every screen in the browser after the MAP push. MAP is clean. STACK, PROFILE and CREW still carry the drafting tells you named: `//` labels, spaced mono capitals, Archivo, crosshairs, boxed chips, the boxed tab bar, big-number stat rows, and progress bars. The plan is `docs/superpowers/plans/2026-11-23-identity-pass.md`, in four tasks: shell, STACK, PROFILE, then CREW and TV.

- **Check: screen titles become sentence-case Hanken** ("Map", "Stack"…), and Archivo and IBM Plex Mono leave the app. You named both as tells. If you miss the big condensed titles, that's the place to push back.
- **Check: STACK becomes one sentence instead of a dashboard** ("In Core you hold 64% of the gym: 6 walls, one contested and one fading."). Its planes print held walls in cobalt or vermilion, since you asked for more colour there. The animation stays.
- **The CREW roster bars were vermilion for your own crew.** That breaks the ink rule (your crew is cobalt). The bars go, and the counts turn cobalt.

### Identity pass: done and reviewed

All four tasks (shell, STACK, PROFILE, CREW/TV/onboarding) are on `map-flow`, `7d2b3e6..428e244`. The final review (Sonnet) found 0 critical and 2 important issues, both fixed in `428e244`: the TV crews panel now counts distinct walls, and the generated `tsconfig.tsbuildinfo` is no longer tracked.

Rulings I made in this pass:

1. **Check:** screen titles are sentence-case Hanken ("Map", "Stack", "Crew", "Profile"), and Archivo and Plex are gone app-wide. If wrong, it costs the big condensed titles, if you miss them.
2. A `live.spec` focus-label test was retargeted to Portside, because the taller map pushed Arch's label to its fallback. The assertion stays strict. If wrong, it costs nothing.
3. STACK on mobile reserves space below the "sign in" link, so the planes don't jump when the sentence changes length. If wrong, it costs some empty space under short sentences.
4. The CREW header counts distinct walls ("Low Tide holds 6 walls across 2 tiers."), not layers. If wrong, the number differs from the crew score, which still drives the ranking.
5. The colour squares were removed from the since-last-visit replay, because the caption already says lost or contested. The dead `.vekt-mono` class was removed too.
6. The TV crews panel counts distinct held units (a wall or a region), the same way CREW does.

**Check:** the "VEKT" wordmark on onboarding and the "SST" gym label in the header are the only all-caps text left. I kept both as names.

Minor follow-ups, not blocking:
- "Roster 4" and "Since your last visit 5" show bare counts in headings. They need a unit, or no count.
- `font-bold` is used, but only Hanken 400/500/600 are loaded.
- `tabular-nums` should be set once on `html`.
- Profile champion banners are filled vermilion, but they are yours, so they should be cobalt.
- The tells sweep doesn't check uppercase text.
- `ChipState` and `nextChipState` should be renamed.
- `LogButton.tsx` is dead.
- The roster is matched by display name, so the worker should send a `userId` with held walls.
- The STACK tier underline is 2.96:1 on obsidian.

### Screenshots after the identity pass

- Every screen's checkpoint shots were retaken with the new header and tabs. The exceptions are `04-log-*` and `14-map-log-*`, which still show the old chrome: `log-shots.spec` is stale (8/8 fail), and the `14-*` pair was a one-off shot from MAP Task 7 that no spec writes. Follow-up: rewrite `log-shots.spec` against the current wall sheet and fold the 14 shots into it.
- `docs/overnight/built-map.png` and `built-screens.png` are contact sheets of the current build at 390x844.
