# Territory steps 1 and 2 (take lines and bounties) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every log says what it did to the map, and every gym gets weekly hold, climb and sealed
bounties in every grade band.

**Architecture:** Pure bounty rules live in `@vekt/engine` (`bounties.ts`). The worker stores each
week's bounties in a new D1 table, created and settled by one idempotent step (`ensureBounties`) that
runs before the league's weekly close. Climb bounties pay at the send (log route, and the hold-release
alarm); hold bounties pay when the week is settled, using standings as at `endsAt` from GymRoom. The
web app reads bounties from the gym payload and the log response.

**Tech Stack:** TypeScript, Cloudflare Workers + D1 + Durable Objects (Hono), Zod, React 19, GSAP /
motion, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-territory-bounties-design.md` (owner approved 2026-11-27).

## Where to build

- Create a worktree and branch `territory-bounties` from the tip of `multi-gym` (use
  superpowers:using-git-worktrees). `multi-gym` already contains all of `pilot`, plus gym scoping,
  Scout & Lock, FA names and the territory-format rebuild.
- Copy the spec and this plan into the new worktree's `docs/superpowers/` (they were written in the
  `pilot` folder, untracked).
- Never edit the `pilot` folder or `.claude/worktrees/loop` (other sessions work there).
- Commit only when the owner asks (CLAUDE.md). Review packages use working-tree snapshots, as in the
  Divisions plan.

## Global Constraints

- Hold bounty: **40 XP**, paid at the weekly close (Monday 00:00 gym-local) to whoever holds the wall at
  that tier as at `endsAt`; a crew holder pays each member who meets the guard; a solo holder is paid
  too. Guard: a counting send on that wall, at that tier, with `effective_at` in the week (a held send
  counts once released).
- Climb bounty: first counting send of the climb that week gets **50 XP**; every other counting first
  send of it that week gets **10 XP**.
- Mystery: one climb bounty per tier per week is sealed; reward drawn when the week opens from
  **25 / 50 / 100 / 150 XP at 40 / 35 / 20 / 5 %**, stored, never sent to a phone before that player
  claims it. Late senders get the 10 XP share.
- Per gym, per tier band, per week: **2 hold bounties, 2 climb bounties (1 sealed)**. Fewer if the band
  has too few candidates, never borrowed from another band.
- Claim cap: at most **2 full climb-bounty rewards per player per week** across all bands; past the cap,
  the share. The cap counts full rewards actually won. Hold bounties aren't capped.
- You claim only in your own band: the bounty's tier must equal the send's `tierAtSend`.
- Only a counting first send (`counts_for_territory = 1`, not `is_repeat`) claims; a held send claims
  only after its hold clears. Laps pay nothing.
- A send's week is the week of its `effective_at`. "First" = first recorded (arrival order),
  via `INSERT OR IGNORE` on a deterministic id.
- Ledger ids: full climb reward `bounty:{bountyId}`; climb share and hold payouts
  `bounty:{bountyId}:{userId}`. Kind `bounty`. `ref_id` = the bounty id. Hold payouts are stamped
  `created_at = endsAt - 1`; climb payouts at the send's `now`.
- Bounty ids: `{gymId}:{weekStart}:{tier}:{slot}`, slot `h1`, `h2`, `c1`, `c2`.
- Picking is deterministic from a seed of gym id and week start; a week's bounties are never re-picked.
- Every gym gets bounties, league or not. First run mid-week creates the current week's bounties.
- A bounty whose wall is stripped, or whose climb's set ends, mid-week is void: it disappears and pays
  nothing more; paid XP stays.
- Nothing goes on the gym TV. No alert, copy or reward punishes a rest day.
- Copy, exactly as the spec fixes it: "You took the Cave from Ana", "The Cave is yours",
  "Low Tide took Portside", "30 from taking the Cave", "You hold the Cave, 40 ahead of Ana",
  "Low Tide holds 4 of 7 in Portside", "Bounty climb", "Bounty! +50", "+10 bounty share",
  "Hold this at Monday's close: +40", "Bounty +50", "Sealed", "FA open", "First ascent!",
  "Bounties +90".
- Markers: Phosphor duotone placeholders. New file `map/BountyMarkers.tsx`; don't edit
  `AreaMarkers.tsx`.
- No remote D1 migration or deploy without the owner's yes.

## Review Focus

1. Two phones sending the same bounty climb in the same second: exactly one full reward, the other
   gets the share (Task 4 test).
2. A player who already won 2 full rewards this week sends a third unclaimed bounty climb first: they
   get the share, and the full reward stays open for the next sender (Task 4 test).
3. The settle step runs late (cron missed hours) after someone took the wall after Monday 00:00: the
   holder as at `endsAt` is paid, not the later one (Task 5 test).
4. A gym whose band has 1 wall and 2 climbs: it gets what it can (1 hold, 2 climb), nothing borrowed,
   no crash (Task 1 test).
5. A sealed bounty's amount never appears in the gym payload for a viewer who hasn't claimed it,
   including after someone else claimed it (Task 6 test).

---

### Task 1: Bounty rules in the engine

**Files:**
- Create: `packages/engine/src/bounties.ts`
- Modify: `packages/engine/src/types.ts` (GymConfig gains `bounties`), `packages/engine/src/config.ts`
  (defaults), `packages/engine/src/index.ts` (export)
- Test: `packages/engine/test/bounties.test.ts`

**Interfaces:**
- Produces:
  - `GymConfig['bounties'] = { holdPerTier: number; climbPerTier: number; sealedPerTier: number;
    holdXp: number; climbXp: number; shareXp: number; claimCapPerWeek: number;
    mysteryDraw: Array<{ xp: number; weight: number }> }`, defaults
    `{ holdPerTier: 2, climbPerTier: 2, sealedPerTier: 1, holdXp: 40, climbXp: 50, shareXp: 10,
    claimCapPerWeek: 2, mysteryDraw: [{xp:25,weight:40},{xp:50,weight:35},{xp:100,weight:20},{xp:150,weight:5}] }`.
  - `type BountyPick = { id: string; tier: TierName; kind: 'hold' | 'climb'; slot: 'h1'|'h2'|'c1'|'c2';
    wallId: string; climbId: string | null; sealed: boolean; rewardXp: number; shareXp: number }`
  - `pickBounties(args: { gymId: string; weekStart: number; now: number; cfg: GymConfig;
    walls: Array<{ id: string; fresh: boolean }>;
    climbs: Array<{ id: string; wallId: string; tier: TierName; setStartedAt: number; sends: number; styles: string[] }>;
    layers: Array<{ wallId: string; tier: TierName; holder: string | null; top: number; second: number }>;
    lastWeekSends: Array<{ wallId: string; tier: TierName; sends: number }> }): BountyPick[]`
  - `seededRandom(seed: string): () => number` (deterministic, 0–1)
  - `drawMystery(rand: () => number, draw: GymConfig['bounties']['mysteryDraw']): number`
  - `fullOrShare(fullsWonThisWeek: number, fullAlreadyTaken: boolean, cfg: GymConfig): 'full' | 'share'`

- [ ] **Step 1: Write the failing tests** in `packages/engine/test/bounties.test.ts`:
  - `pickBounties` is deterministic: same args twice → deep-equal output; a different `weekStart` →
    different picks for a gym with enough candidates.
  - Per tier: 2 hold (`h1`,`h2`), 2 climb (`c1`,`c2`), exactly 1 climb pick `sealed: true` with
    `rewardXp` in {25,50,100,150} and `shareXp: 10`; unsealed climb `rewardXp: 50`, hold `rewardXp: 40`.
  - Hold candidates: a held wall whose `second >= top / 2` is picked before a wall with the most
    `lastWeekSends`; fresh walls are never picked.
  - Climb candidates: fewest `sends` first; only climbs whose `setStartedAt <= now - 3 days`; the two
    picks are on different walls; when locked styles exist they differ if possible.
  - Ids are `` `${gymId}:${weekStart}:${tier}:${slot}` ``.
  - A band with 1 eligible wall and 2 eligible climbs on one wall → 1 hold, 1 climb (different-walls
    rule) and nothing from other bands; a band with nothing → no picks, no throw.
  - `drawMystery` with a stub `rand` (cumulative weights 40/75/95/100): 0.39 → 25, 0.74 → 50,
    0.94 → 100, 0.99 → 150.
  - `fullOrShare(0,false)` → full; `fullOrShare(2,false)` → share; `fullOrShare(0,true)` → share.

- [ ] **Step 2: Run to verify they fail**
  Run: `npx vitest run packages/engine/test/bounties.test.ts`
  Expected: FAIL, `pickBounties` not exported.

- [ ] **Step 3: Implement** `bounties.ts` and the config. Seed = `` `${gymId}:${weekStart}` ``; use it
  for tie-breaks between equal candidates and for which climb pick is sealed and its draw. Bands come
  from `TIERS`, so a gym with other tier bands needs no change.

- [ ] **Step 4: Run to verify they pass**, then the engine suite.
  Run: `npx vitest run packages/engine` → all pass.

---

### Task 2: The bounties table, ledger kind and shared types

**Files:**
- Create: `apps/worker/migrations/0018_bounties.sql`
- Modify: `apps/worker/src/db/schema.ts` (table `bounties`; `xp_ledger.kind` enum gains `'bounty'`),
  `packages/shared/src/api.ts` (schemas below)
- Test: `apps/worker/test/bounties.test.ts` (new; the migration applies and the table accepts a row),
  `packages/shared/src/api.test.ts`

**Interfaces:**
- Produces:
  - Table `bounties(id TEXT PK, gym_id TEXT NOT NULL, week_start INTEGER NOT NULL, tier TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('hold','climb')), slot TEXT NOT NULL, wall_id TEXT NOT NULL,
    climb_id TEXT, sealed INTEGER NOT NULL DEFAULT 0, reward_xp INTEGER NOT NULL,
    share_xp INTEGER NOT NULL, void_at INTEGER, settled_at INTEGER, created_at INTEGER NOT NULL)`,
    index on `(gym_id, week_start)`.
  - Shared Zod: `BountySchema = { id, tier, kind: 'hold'|'climb', wallId, climbId: string|null,
    sealed: boolean, rewardXp: number|null /* null while sealed and unclaimed by the viewer */,
    shareXp: number, fullTaken: boolean, youClaimed: 'full'|'share'|null }`;
    `GymPayloadSchema` gains `bounties: BountySchema[]` (optional so old payloads parse);
    `LogResponseSchema` gains `bounties: Array<{ bountyId: string; clientId: string; kind: 'full'|'share'; xp: number; sealed: boolean }>` (optional);
    `lastResult` gains `bountyXp: number` (optional, int).

- [ ] **Step 1: Write the failing tests:** migrated test DB has `bounties` and accepts an
  `xp_ledger` row with kind `'bounty'`; `LogResponseSchema` parses a response with and without
  `bounties`; `GymPayloadSchema` parses a sealed bounty with `rewardXp: null`.
- [ ] **Step 2: Run to verify they fail.** `npx vitest run apps/worker/test/bounties.test.ts packages/shared` → FAIL.
- [ ] **Step 3: Implement.** If `xp_ledger.kind` is enforced by a SQL CHECK, the migration rebuilds the
  table keeping the ledger guard triggers from `0002_ledger_guards.sql`; if it's only the Drizzle enum,
  no rebuild. Check the latest migration that touched `xp_ledger` before choosing.
- [ ] **Step 4: Run to verify they pass**, then `npm run typecheck`.

---

### Task 3: Create and void bounties (`ensureBounties`)

**Files:**
- Create: `apps/worker/src/bounties.ts`
- Modify: `apps/worker/src/index.ts` (cron), `apps/worker/src/routes/league.ts` (board read),
  `apps/worker/src/routes/gym.ts` (gym read)
- Test: `apps/worker/test/bounties.test.ts`

**Interfaces:**
- Consumes: `pickBounties`, `seededRandom`, `weekOf` (engine); `GymRoom.getState()` layers.
- Produces:
  - `type LayersFn = () => Promise<LayerStateDTO[]>`
  - `type HoldPayFn = (weekStart: number, endsAt: number, holds: Array<{ bountyId: string; wallId: string; tier: TierName }>) => Promise<Array<{ bountyId: string; userId: string }>>` (Task 5 implements it)
  - `ensureBounties(db: D1Database, gymId: string, now: number, deps: { layers: LayersFn; holdPay?: HoldPayFn }): Promise<void>`:
    1. settle finished weeks (Task 5 fills this in; here it's a no-op hook);
    2. void current-week bounties whose wall has no live set or whose climb's set has ended
       (`void_at = now`);
    3. if the current week has no bounties for this gym, pick and `INSERT OR IGNORE` them.
- Call order everywhere: `ensureBounties` then `ensureWeek`, inside the same per-gym try/catch in the
  cron; in the league route, a failure of either is logged and the board still serves (as today). The
  gym route calls `ensureBounties` too (league or not), and failure there never fails the gym read.

- [ ] **Step 1: Write the failing tests:** a gym with walls and climbs in two bands gets 4 bounties per
  band on first call; a second call creates nothing new; a gym with **no league config** still gets
  bounties; a call mid-week creates the current week's; stripping a bounty wall then calling again
  sets `void_at`; `fresh` walls (set status `fresh`) never get a hold bounty; candidates use counting
  sends only.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.** Inputs for `pickBounties` come from D1 (walls with their live set, climbs
  with grade → tier via `tierForGrade`, counting-send counts this set, locked styles from
  `consensus_styles_json`, last week's counting sends per wall and tier) and from `layers()` (holder
  user or crew side via the payload's holder, `top`/`second` = first two `standings[].live`).
- [ ] **Step 4: Run to verify they pass**, then `npx vitest run apps/worker`.

---

### Task 4: Climb bounties pay at the send

**Files:**
- Modify: `apps/worker/src/bounties.ts` (claim function), `apps/worker/src/routes/log.ts` (call it,
  add `bounties` to the response), `apps/worker/src/gym-room.ts` (`doAlarm`: claim for released holds)
- Test: `apps/worker/test/log.test.ts`, `apps/worker/test/bounties.test.ts`, `apps/worker/test/gym-room.test.ts`

**Interfaces:**
- Produces: `claimClimbBounties(db: D1Database, gymId: string, sends: Array<{ ascentId: string; clientId: string; userId: string; climbId: string; tierAtSend: TierName; effectiveAt: number }>, now: number, cfg: GymConfig): Promise<LogResponse['bounties']>`
  - Only call it with counting, not-held, non-repeat sends.
  - Finds non-void climb bounties for that climb, tier = `tierAtSend`, week = `weekOf(effectiveAt)`.
  - Full vs share: `fullOrShare(fulls won by the user this week, full already taken, cfg)`. Full insert
    uses id `bounty:{bountyId}` with `INSERT OR IGNORE`; if it didn't insert (race lost), insert the
    share instead. Then return what was actually written.
- The log route adds the returned list to the response as `bounties`.
- `doAlarm`: for ascents whose hold cleared in `(since, now]`, call `claimClimbBounties` for those that
  are counting first sends.

- [ ] **Step 1: Write the failing tests:**
  - first counting send → `{ kind: 'full', xp: 50 }` and a ledger row `bounty:{id}`; second player →
    `share`, 10;
  - two `claimClimbBounties` calls racing (`Promise.all`) for different users → exactly one full;
  - a player with 2 fulls this week sends a third bounty climb first → share 10, and the next player
    gets the full 50;
  - a repeat send, an uncounted send (`outside_hours`), and a send in another band → no claim;
  - a held send → nothing at log time; after the alarm passes `hold_until` → the claim is written
    (full if still open);
  - a void bounty pays nothing; a sealed bounty pays its stored `reward_xp` and returns `sealed: true`.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify they pass**, then `npx vitest run apps/worker`.

---

### Task 5: Hold bounties pay at the weekly settle

**Files:**
- Modify: `apps/worker/src/gym-room.ts` (new `holdBountiesAt`), `apps/worker/src/bounties.ts`
  (settle in `ensureBounties`), `apps/worker/src/index.ts` and `routes/league.ts` (pass `holdPay`)
- Test: `apps/worker/test/gym-room.test.ts`, `apps/worker/test/bounties.test.ts`

**Interfaces:**
- Produces: `GymRoom.holdBountiesAt(weekStart: number, endsAt: number, holds: Array<{ bountyId: string; wallId: string; tier: TierName }>, slug?: string): Promise<Array<{ bountyId: string; userId: string }>>`
  - Read-only, like `podiumAt`: ascents with `effectiveAt < endsAt`, `scoreLayers(now: endsAt)`, the
    `prevAt:{weekStart}` snapshot for ties. Reuse `podiumAt`'s guard and crew expansion (factor the
    shared part out rather than copying it).
  - The wall's holder at that tier: a crew pays each member with a guard send; a solo holder is paid
    if they meet the guard.
- `ensureBounties` step 1: for each finished week with unsettled, non-void hold bounties, call
  `holdPay`, write `INSERT OR IGNORE` rows `bounty:{bountyId}:{userId}`, kind `bounty`,
  `created_at = endsAt - 1`, XP = the bounty's `reward_xp`, then set `settled_at`. A throw leaves the
  week unsettled; because `ensureBounties` runs before `ensureWeek` in the same try, the league week
  also stays open and both retry next tick.

- [ ] **Step 1: Write the failing tests:** crew holder pays only guard-meeting members 40 each; solo
  holder paid; a take after `endsAt` doesn't change who's paid; a rerun pays nothing new and leaves
  `settled_at` set; a void hold bounty pays nothing; the payout lands before the league close, so it
  changes who goes up (one player 30 veks behind another + a 40 hold bounty → promoted instead).
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify they pass**, then `npx vitest run apps/worker`.

---

### Task 6: Bounties in the gym payload and the week result

**Files:**
- Modify: `apps/worker/src/routes/gym.ts` (current week's non-void bounties, viewer-aware),
  `apps/worker/src/routes/league.ts` (`lastResult.bountyXp`)
- Test: `apps/worker/test/gym-route.test.ts`, `apps/worker/test/league-route.test.ts`

**Interfaces:**
- Consumes: `BountySchema`, `lastResult.bountyXp` (Task 2).
- Gym payload `bounties`: `rewardXp` is `null` for a sealed bounty unless the viewer has a ledger row
  for it; `fullTaken` from the `bounty:{id}` row; `youClaimed` from the viewer's rows. All tiers are
  sent; the client filters to the viewer's tier.
- `lastResult.bountyXp` = sum of the viewer's kind-`bounty` XP in that week.

- [ ] **Step 1: Write the failing tests:** sealed amount is `null` for a signed-out viewer, for a
  viewer who didn't claim, and **after another player claimed it**; it's the number for the claimer;
  void bounties aren't listed; `bountyXp` sums hold and climb payouts for the week.
- [ ] **Step 2–4:** fail, implement, pass; then `npx vitest run apps/worker`.

---

### Task 7: Step 1 on the phone: the take line

**Files:**
- Create: `apps/web/src/log/takeLine.ts`
- Modify: `apps/web/src/log/Payoff.tsx` (show the line with the tally), `apps/web/src/log/TickMoment.tsx`
  (show it under the headline), the caller in `apps/web/src/map/WallSheet.tsx` that builds the run
  (pass the inputs)
- Test: `apps/web/src/log/takeLine.test.ts`, `apps/web/e2e/map.spec.ts`

**Interfaces:**
- Consumes: `predictLog` (`map/logReaction.ts`), the territory areas and sides from the gym state
  (`useGymLive`).
- Produces: `takeLine(args: { prediction: Prediction; wallName: string; batch: number;
  layer: LayerStateDTO | undefined; viewer: Viewer; area?: { name: string; holder: string | null;
  counts: Record<string, number>; walls: number }; mySide: string | null;
  sideName: (id: string) => string }): string | null`
  - Order: took from someone → "You took the {wall} from {rival side}"; claimed open → "The {wall} is
    yours"; crew member and the flip completes taking the area → "{crew} took {area}"; short →
    "{n} from taking the {wall}"; already held → "You hold the {wall}, {n} ahead of {rival}";
    crew member otherwise → "{crew} holds {k} of {walls} in {area}". Numbers rounded to whole points.
  - Area lines only when `mySide` is a crew; area prediction adds 1 wall to the crew's count when the
    log flips a wall in that area.
- Reduced motion: the line fades in; nothing moves.

- [ ] **Step 1: Write the failing unit tests** for each line, including "From" naming a crew vs a
  player, rounding, and a solo viewer never getting an area line.
- [ ] **Step 2–4:** fail, implement, pass (`npx vitest run apps/web/src/log`).
- [ ] **Step 5: e2e** (390 px and desktop): log on an open wall → "The Arch is yours" visible in the
  tick moment; log short of a rival → "{n} from taking …".

---

### Task 8: Bounties on the map, the sheet and the tick moment

**Files:**
- Create: `apps/web/src/map/BountyMarkers.tsx`, `apps/web/src/map/bountyCopy.ts`
- Modify: `apps/web/src/screens/Map.tsx` (render markers), `apps/web/src/map/WallSheet.tsx` (climb
  flags, hold line), `apps/web/src/map/GymSheet.tsx` (Zones sheet "Bounties" row and list),
  `apps/web/src/log/tickView.ts` + `TickMoment.tsx` (bounty beat), `apps/web/src/log/useLogQueue.tsx`
  (carry `bounties` from the response; toast when it arrives after the tick moment closed),
  `apps/web/src/stack/WeekResult.tsx` ("Bounties +{n}" line)
- Test: `apps/web/src/map/bountyCopy.test.ts`, `apps/web/src/log/tickView.test.ts`, `apps/web/e2e/map.spec.ts`, `apps/web/e2e/stack.spec.ts`

**Interfaces:**
- Consumes: gym payload `bounties`, log response `bounties`, `lastResult.bountyXp`.
- Markers and lists show the viewer's tier only. Sealed shows "Sealed" and no amount until
  `youClaimed`.
- FA open: a climb on a wall with `setStatus === 'fresh'` and `scout.scouts === 0` shows "FA open" in
  the sheet; the tick moment says "First ascent!" when the server's answer shows this send was the
  climb's first counting send (scouts was 0 before it).
- Tick moment: right after a log on a bounty climb, "Bounty climb" with no number; when the answer
  arrives, the beat plays "Bounty! +{xp}" or the sealed reveal counting up, or "+10 bounty share".
  If the answer arrives after Continue, a toast shows the same line.
- Wall sheet: hold bounty line "Hold this at Monday's close: +40"; climb rows "Bounty +50" or "Sealed".
- Week result: "Bounties +{bountyXp}" when > 0.

- [ ] **Step 1: Write the failing tests:** copy helpers (sealed vs not, claimed vs not, share);
  `tickView` turns a response with `bounties` into the beat; e2e with mocked payload: markers only for
  the viewer's tier, sealed shows no number, the reveal after a mocked log answer, the toast after
  Continue, the week-result line.
- [ ] **Step 2–4:** fail, implement, pass (`npx vitest run apps/web` and the two e2e files).

---

### Task 9: Browser check and screenshots

- [ ] Run the local worker and web app (`.claude/launch.json` in the new worktree), apply migration
  0018 locally, sign in with the local preview login, and as a climber: log on a bounty climb, see the
  take line and the bounty beat; open the wall sheet and the Zones bounties list; check a sealed
  bounty shows no amount before claiming. At 390 px and desktop. Check the console.
- [ ] Save screenshots to `docs/screenshots/territory-bounties/` and send them (SendUserFile). Say
  plainly what couldn't be checked live (the Monday settle can be shown with a test clock only).
- [ ] Full suites: `npm run typecheck`, `npm test`, `npx playwright test` → green except known flakes,
  named.
