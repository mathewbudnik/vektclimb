# Climber DNA Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compute a climber's DNA (skill levels, tips, links, style name, top three) from their sends and tags, and serve it at `GET /api/me/dna`.

**Architecture:** A pure function `computeDna` in `packages/shared/src/dna.ts` takes plain send and tag records and returns the DNA. The worker route gathers the records from D1 (sends, Plastic setter tags, the climber's own scout votes, locked crowd votes, the gym's wall terrain) and calls it. Nothing is stored. No screens change in this plan.

**Tech Stack:** TypeScript, zod, Vitest, Hono on Cloudflare Workers, D1.

**Spec:** `docs/superpowers/specs/2026-12-03-climber-dna-design.md` (sections 1 to 4 and 8; slice 3's "DNA rules" half). Tags table, tag step, You screen, public route and banner are later plans.

## Global Constraints

- Strands and skills, in this order (spec section 1):
  - terrain: slab, vert, dihedral, arete, overhang, roof
  - holds: jug, sidepull, crimp, pinch, sloper, pocket
  - movement: mantle, drop-knee, heel-hook, toe-hook, compression, dyno
- Skill ids keep the stored `StyleId` form (`terrain-roof`, `holds-crimp`, `movement-drop-knee`). Stored tags are never rewritten; old ids map when read:
  - cave → roof, prow → arete, lip → overhang, gaston → sidepull, volume → sloper, deadpoint → dyno, coordination → dyno
  - traverse, undercling, dual-tex, smearing, flagging are dropped (not shown)
- A skill's level is the highest grade G such that at least 3 different climbs of that skill are graded G or harder. The tip is the hardest single climb of that skill. With 1 or 2 climbs: no level, the tip, and "n of 3 sends to V{easiest of those}".
- Next step: the count of different climbs at level+1 or harder, out of 3 ("2 of 3 sends to V5"). When the level already equals the cap, `next` is null (no "0 of 3" that can never move).
- A climb counts once however often repeated. Ungraded climbs (`grade_numeric` null) never count.
- Every send counts for DNA, territory or not (late logs, home logs). Held sends (`hold_until` in the future) do not count yet.
- Cap: levels, tips and links never exceed the cap. Cap = the highest `hardest` grade badge across all gyms (`gradeBadges`), i.e. the hardest counting, verified send. With no such send the DNA is empty and reads "Check in and send one climb to start your DNA" (`state: 'no_cap'`).
- Whose tag counts, per climb and strand, first that exists: setter's tag; the climber's own tag; the crowd's (scouting locked); for terrain only, the wall's terrain.
- Links join two skills on different strands. One climb with both earns the link; the link's grade is the hardest such climb, capped. Return every earned link, hardest first.
- Unearned halves: for the three strongest skills, the ones with no link at all, at most three.
- Style name needs 10 tagged sends (a send whose climb has at least one counted tag). Before that: `state: 'forming'`, with the count.
- Best skill in a strand: highest level, then hardest tip, then more sends, then most recent send. A clear lead beats the next in its strand by a grade, or by 3 sends when the grades match (compare levels; a skill with no level is below any level).
- Name: best terrain + best hold when both clear ("Overhang crimper"); only one clear: that one alone ("Crimper", "Overhang climber"); neither: "All-rounder". Movement replaces the hold when its best is a clear lead by at least one grade and its level equals the climber's best level among all skills ("Overhang dynamic climber"; alone: "Dynamic climber").
- Endings: Crimper, Pincher, Jug climber, Sloper climber, Sidepull climber, Pocket climber; Mantle climber, Drop knee climber, Heel hook climber, Toe hook climber, Compression climber, Dynamic climber. Terrain adjectives are the skill names: Slab, Vert, Dihedral, Arete, Overhang, Roof. With terrain in front, "X climber" endings lose nothing: "Roof heel hook climber"; "Crimper" stays "Roof crimper".
- Top three: the three highest skills by the "best" order above across all strands, with their level (or tip when no level).
- Grades are `grade_numeric` (V0 = 0). Text uses "V{n}".
- Not in this plan: the section 3 link prompt ("Link crimp and heel hook: V4 on Arch 2"), deferred to the You slice. Ropes: climbs carry no discipline yet and every seeded gym's graded climbs are boulders; revisit when ropes ship.
- Files other sessions are editing stay untouched: no edits to `apps/worker/src/routes/me.ts` or `packages/shared/src/api.ts`. Shared changes are new files plus one export line in `packages/shared/src/index.ts`; the worker adds one `app.route` line in `apps/worker/src/index.ts`.

## Review Focus

1. A climber with no verified send but many home logs: `no_cap`, nothing leaks above zero.
2. Repeats of one climb on different days: one climb, never three.
3. A climb tagged by setter and by the climber differently: the setter's wins for that strand; the other strand still uses the climber's.
4. A send later removed or held: it drops out on the next read (nothing cached).
5. Old ids in stored votes (cave, gaston, coordination): mapped, and dropped ids never appear.

---

### Task 1: The pure engine

**Files:**
- Create: `packages/shared/src/dna.ts`, `packages/shared/src/dna.test.ts`
- Modify: `packages/shared/src/index.ts` (export it)

**Interfaces:**
- Produces:
  - `type Strand = 'terrain' | 'holds' | 'movement'`
  - `DNA_SKILLS: Record<Strand, readonly StyleId[]>` (the 18, in the order above)
  - `skillOf(id: string): StyleId | null` (maps old ids, drops the five, rejects unknown)
  - `type DnaClimb = { climbId: string; grade: number | null; sentAt: number; tags: { setter: string[]; own: string[]; crowd: string[]; wall: string | null } }` (one per climb, `sentAt` the latest send)
  - `type DnaSkill = { id: StyleId; strand: Strand; level: number | null; tip: number | null; sends: number; next: { count: number; of: 3; grade: number } | null }`
  - `type DnaLink = { a: StyleId; b: StyleId; grade: number }`
  - `type Dna = { state: 'no_cap' | 'forming' | 'named'; cap: number | null; taggedSends: number; style: string | null; top: StyleId[]; skills: DnaSkill[]; links: DnaLink[]; halves: StyleId[] }`
  - `computeDna(climbs: DnaClimb[], cap: number | null): Dna`
  - zod `DnaSchema` for the response, in `dna.ts`.

- [ ] **Step 1: Failing tests** in `dna.test.ts`, at least these, with the spec's values:
  - two V4 crimps and one V5 → crimp level 4, tip 5
  - three climbs at V2, V4, V6 → level 2, tip 6, next `{count: 2, of: 3, grade: 3}` (V4 and V6 are V3 or harder)
  - one V3 and one V5 crimp → level null, tip 5, next `{count: 2, of: 3, grade: 3}`
  - cap 5 with ten V9 crimps → level 5, tip 5
  - cap null → `state: 'no_cap'`, empty skills/links
  - same climb id twice in input is impossible (input is per climb); the route test covers repeats
  - link: one climb tagged crimp + heel hook at V4 earns `{a:'holds-crimp', b:'movement-heel-hook', grade:4}`; two separate climbs (one crimp, one heel hook) earn none
  - tag precedence: setter `holds-sloper`, own `holds-crimp` → sloper counts; own `movement-dyno` still counts
  - wall terrain is used only when no setter, own or crowd terrain
  - old ids: own `terrain-cave` counts as roof; `holds-undercling` counts for nothing
  - 9 tagged sends → `forming`, `taggedSends: 9`, `style: null`
  - naming: clear overhang + clear crimp → "Overhang crimper"; only crimp clear → "Crimper"; neither → "All-rounder"; dyno clear by a grade and equal to best level → "Overhang dynamic climber"
  - clear lead by sends when grades match: crimp level 4 with 7 climbs vs pinch level 4 with 4 → clear; with 6 vs 4 → not
  - top three ordered by the best order; halves at most three and only unlinked top skills
- [ ] **Step 2: Run** `npx vitest run packages/shared/src/dna.test.ts` → fails (module missing)
- [ ] **Step 3: Implement** `computeDna`. Per strand, the counted tag is the first present of setter, own, crowd (wall too for terrain); within a source, use the first id that maps into that strand. Skill grades are `min(grade, cap)`.
- [ ] **Step 4: Run** the test file and `npm test -w packages/shared` → all pass; `npm run typecheck -w packages/shared` clean
- [ ] **Step 5: Commit** `feat(dna): the Climber DNA engine: skill levels, links and style name from sends and tags`

### Task 2: `GET /api/me/dna`

**Files:**
- Create: `apps/worker/src/dna.ts` (D1 reads → `DnaClimb[]` and cap), `apps/worker/src/routes/dna.ts` (the route), `apps/worker/test/dna-route.test.ts`
- Modify: `apps/worker/src/index.ts` (one `app.route('/api/me', dnaRoutes)` line)

**Interfaces:**
- Consumes: `computeDna`, `DnaClimb`, `DnaSchema`, `skillOf` from Task 1; `gradeBadges` from `apps/worker/src/grade.ts`; `requirePlayer` as `/profile` uses it.
- Produces: `GET /api/me/dna` → `Dna` JSON, `requirePlayer` like `/profile`.

Sources per climb, for now: own = the player's `climb_scouts.styles_json`; crowd = `consensus_styles_json` when `scout_locked_at` is set. Setter and wall are passed empty (`[]`, `null`): no gym has real setter or wall-terrain data (spec section 6: "The wall does not know its terrain yet"), and the five-bucket Plastic guess would overrule a climber's own tag. Parse stored JSON defensively (malformed → no tags). Cap = max `hardest` over every gym the player has sends at; on this branch a send counts for territory only with a visit, so that is the verified hardest.

- [ ] **Step 1: Failing route tests** with the existing D1 test harness (`apps/worker/test/d1.ts`, see `profile.test.ts`):
  - signed out → 401; no profile → same as `/profile`
  - three sends of one climb on three days → that skill has `sends: 1`
  - a non-territory send counts; a held send (hold_until in the future) does not
  - home-logged V9s with a verified V5 → nothing above 5
  - no verified send anywhere → `state: 'no_cap'`
  - own scout vote `['holds-crimp','movement-heel-hook']` on a V4 the player sent → link crimp/heel hook at 4
  - a locked crowd vote counts when the player has no own vote; the own vote wins when both exist
  - malformed `styles_json` → that climb has no tags, no error
  - response parses with `DnaSchema`
- [ ] **Step 2: Run** `npx vitest run apps/worker/test/dna-route.test.ts` → fails
- [ ] **Step 3: Implement** the reads (one query for the player's sends grouped by climb, max `effective_at`, joined to climbs, sets, the own vote) and the route
- [ ] **Step 4: Run** `npm test -w apps/worker` and root `npm run typecheck` → pass
- [ ] **Step 5: Commit** `feat(dna): GET /api/me/dna serves the climber's DNA`
