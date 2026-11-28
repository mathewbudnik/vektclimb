# Territory, steps 1 and 2: the send that changes the map, and bounties (design, 2026-11-27)

## Why

VEKT's edge over Kaya and Strava is the territory game. Kaya has every gym's climbs; VEKT can't beat
that database, so it has to be the thing climbers *want* open during a session. The owner's brief
(2026-11-27): make the territory game fun, rewarding and a little addictive, without "random stuff
added just to add stuff", and without letting someone with lots of time stomp the map.

Today the game works but feels passive: you climb, points add up, the map updates. Two things fix
most of that, and they are this design:

1. **Step 1, the send that changes the map.** Every log tells you, at once, what it did: you took a
   wall, you're 30 from taking it, your crew now holds 4 of 7 in Portside.
2. **Step 2, bounties.** Each week the map marks a few targets in every grade band, so every session
   has something specific to go after, and a few of them are sealed surprises.

Owner decisions this rests on (2026-11-27):
- **Crews play the territory game**, like a bouldering league of small teams. Solo climbers keep the
  wall race for personal growth and training. Nothing here changes who can hold what.
- **Bounties per category, not one boss boulder.** A single hard boulder only serves Apex climbers.
- **Reward pioneering.** Scout & Lock (multi-gym branch) already pays the first five scouts and names
  the FA. This design makes those visible as targets; it does not pay them twice.
- **No grind advantage.** Bounties must give a twice-a-week climber a real chance.
- **The gym TV is mostly ads.** Nothing here goes on the TV.
- **Every gym gets this.** It must work for any gym on the multi-gym branch, including ropes later.

## Goals
- A climber who logs one send sees what it did to the map within a second, every time.
- Every grade band has at least one bounty every week at every gym.
- A bounty can be won by someone who climbs twice a week.
- Mystery bounties add surprise without adding a new economy.
- Everything is per gym and driven by the gym's config, so a new gym gets it with no code change.

## Non-goals
- Loss alerts, push notifications, the shareable time-lapse, clips on walls (steps 3 to 5, below).
- Borders and "contested now" on the map. The owner likes them; they're a map-rendering job and come
  with step 3.
- Materials, buildings, captains, raids, gate climbs (considered and dropped or parked).
- Cosmetic prizes. Mystery bounties pay XP only until human-made art exists (business rule).
- Any change to how walls are held, fade, tier bands or the weekly league.

## Anti-goals
- A bounty is never paid twice for the same claim.
- Paid XP is never taken back.
- One player can't sweep a band's bounties in a week (see the claim cap).
- No bounty rewards logging from the couch: only a **counting send** (verified, in hours, not held)
  can claim one, the same rule as Scout & Lock.
- No alert, copy or reward punishes a rest day.

## Approaches considered (how bounties are stored)
- **A. Stored rows, made when the week opens (picked).** The weekly open writes each gym's bounties to
  a `bounties` table. A mystery reward has to be fixed before anyone sends, a row is easy to audit,
  and a future setter tool can place bounties by hand into the same table.
- B. Worked out on the fly from a weekly seed. No table, but a sealed reward can't be shown to be
  fixed in advance, and setters could never place one.
- C. A bounty field on walls and climbs. Simplest to read, but it mixes a weekly game rule into the
  gym's physical data and breaks for history.

**Where it's built (my call):** on top of the `multi-gym` branch, in its own worktree and branch
(`territory-bounties`), because that branch already has gym scoping, Scout & Lock and FA names, and
the owner wants every gym to get this. It merges into `multi-gym` when approved. It does not touch the
uncommitted Divisions and design work on `pilot`.

## Step 1: the send that changes the map

The map already floods the wall with your ink on a claim or take (`map/logReaction.ts`), and the
points tally rises over the wall (`log/Payoff.tsx`). What's missing is the **words** and the **crew
view**. One line, chosen in this order, shows with the tally and again in the tick moment:

| What the log did | Line |
|---|---|
| Took a wall from someone | "You took the Cave from Ana" |
| Claimed an open wall | "The Cave is yours" |
| Took an area for your crew | "Low Tide took Portside" |
| Short of taking it | "30 from taking the Cave" (in that tier's points) |
| Already held, now further ahead | "You hold the Cave, 40 ahead of Ana" |
| Crew area progress | "Low Tide holds 4 of 7 in Portside" |
| Claimed a bounty | the bounty line (step 2) wins over all of these |

- The line is predicted on the phone from the current layer, the same way `predictLog` predicts a
  flip today, so it works offline. If the server disagrees, the wall sheet shows the server's number
  quietly; the line is never re-animated.
- "From" names the rival side: a crew name for crews, the player's name for solo holders.
- The area lines ("took Portside", "holds 4 of 7") are for crew members only. The phone predicts them
  from the territory it already receives (area counts per side), adding one wall when the log flips
  a wall in that area.
- Numbers are in that tier's points, rounded, never fractions.
- Reduced motion: the line fades in, nothing moves.

## Step 2: bounties

### Kinds
1. **Hold bounty.** A marked wall pays whoever holds it at the weekly close (Monday 00:00 gym time),
   the same moment and guard as zone podiums: you're paid only if you sent on that wall, at that tier,
   that week. A crew holder pays each member who meets the guard. A solo holder is paid too (owner,
2026-11-27: it keeps the solo wall race worth playing). Default **40 XP**.
2. **Climb bounty.** A marked climb. The first counting send of it that week gets the full reward
   (default **50 XP**). Everyone else who sends it that week gets a share (default **10 XP**).
3. **Mystery bounty.** One climb bounty per tier each week is **sealed**: the map shows a sealed
   marker, and the reward is revealed when you claim it. The reward is drawn when the week opens and
   stored, so it's fixed before anyone sends. Draw (my call): 25 / 50 / 100 / 150 XP at 40 / 35 / 20 /
   5 %. Late senders get the normal 10 XP share.
4. **Unclaimed FAs (a view, not a payout).** On a fresh set, climbs with no FA yet get an "FA open"
   marker, and the tick moment shows "First ascent!" when you take one. FA names and scout XP already
   exist on the multi-gym branch; this only makes them visible as targets.

### How many, and where
Per gym, per tier band, each week (defaults in the gym's config):
- **2 hold bounties.** Picked from walls that have a holder but a close race (second place within
  half the leader's points), or else walls with the most sends last week. Never a wall in its fresh
  phase.
- **2 climb bounties, 1 of them mystery.** Picked from climbs at that tier with the **fewest sends**
  on the current set, at least 3 days old, spread across different walls and, where locked styles
  exist, different styles. This sends people to under-climbed problems, which setters also want.
- If a band has too few walls or climbs to pick from, it gets fewer bounties, never one from another
  band.

### Who can claim what (my calls, from the builder check)
- **Your own band only.** A bounty belongs to a tier band, from the climb's grade (or the wall's
  band for a hold bounty). You can claim it only when your tier at the send (`tierAtSend`) is that
  band. A strong climber can't farm easy-band bounties, and markers and the bounties list show your
  band only. This matches how walls are raced today.
- **The week is the send's week.** A send belongs to the week of its `effective_at`, as the league and
  podiums already do. Among counting sends, "first" means first to be recorded (arrival order), which
  is what `INSERT OR IGNORE` gives. Backdating is already capped at 24 hours.
- **Only a first send of the climb counts.** A repeat send (a lap) of a bounty climb pays nothing.
- **A held send counts once released**, for climb bounties and for the hold-bounty guard alike.

### The claim cap (fairness)
- A player can take the **full** reward of at most **2 climb bounties per week** across all bands.
  After that, they get the 10 XP share on further bounty climbs. Hold bounties aren't capped, because
  holding is already shared out by the guard.
- The cap counts full rewards actually won. Losing a race, or being at the cap, still pays the share.
- Why: the Monday-morning regular can't take every first claim, and the third bounty is still worth
  chasing for someone else.

### Paying
- **Climb and mystery bounties pay at the send.** When the worker records a counting send of a bounty
  climb, it writes `xp_ledger` rows with deterministic ids:
  - full reward: `bounty:{bountyId}` (`INSERT OR IGNORE`, so only the first sender wins, races
    included);
  - share: `bounty:{bountyId}:{userId}`.
  Kind `bounty`. A send that is **held** (outlier hold) claims nothing until the hold clears; the
  existing hold-release path then checks bounties, and the full reward goes to it only if nobody else
  has claimed it in the meantime.
- **Hold bounties pay at the weekly close**, in the same step and order as zone podiums (before
  promotion is decided), with standings as at `endsAt`, ids `bounty:{bountyId}:{userId}`.
- Bounty XP is weekly veks like any XP, so it feeds Divisions.

### Generating
- The weekly open (`ensureWeek`) creates the week's bounties for each gym after closing the last
  week. Idempotent: ids are `{gymId}:{weekStart}:{tier}:{slot}`, inserted with `INSERT OR IGNORE`.
- Picking uses a deterministic seed from the gym and week, so a rerun picks the same bounties. Once
  a week's bounties exist they are never re-picked, even if the standings move.
- **Every gym gets bounties, league or not.** Generation is its own step, run for every gym by the
  cron and the first read of the week, not only inside the league's `ensureWeek` (which skips gyms
  with no league).
- **First deploy mid-week:** the first run creates bounties for the current week straight away. A
  short first week is fine.
- Hold-bounty picking needs live layer standings, which GymRoom has. It's passed in as a callback,
  the way `podiumAt` is passed to the weekly close.
- A bounty whose wall is stripped, or whose climb's set ends, mid-week is void: it disappears from the
  map and pays nothing more. Claims already paid stay paid.
- "Fewest sends" counts counting sends only.

### Data
- New table `bounties`: `id`, `gym_id`, `week_start`, `tier`, `kind` (`hold` | `climb`),
  `wall_id`, `climb_id` (null for hold), `sealed` (bool), `reward_xp`, `share_xp`, `void_at`
  (nullable), `created_at`. Needs a D1 migration (local first; the remote migration needs the owner's
  yes).
- `xp_ledger` kind enum gains `bounty`.
- Gym config gains `bounties: { holdPerTier, climbPerTier, sealedPerTier, holdXp, climbXp, shareXp,
  claimCapPerWeek, mysteryDraw }` with the defaults above, in `DEFAULT_CONFIG`, overridable per gym.
- Bands come from the gym's tier bands, so a ropes gym with its own bands gets bounties in those bands
  with no extra code.

### On screen
- **Map:** a small bounty marker on bounty walls and on walls holding a bounty climb, for the
  viewer's tier only. Sealed bounties show a sealed marker. New file (`map/BountyMarkers.tsx`), placed
  like the area markers, not by editing `AreaMarkers.tsx`.
- **Wall sheet:** bounty climbs are flagged in the climb list ("Bounty +50", "Sealed"). A hold bounty
  shows under the wall's sentence: "Hold this at Monday's close: +40".
- **Offline and the claim result (my call):** the claim is decided by the server, so the phone never
  promises an amount. Right after a log, the tick moment shows "Bounty climb" with no number. When the
  sync answer arrives (at once when online), the bounty beat plays. If it arrives later, because the
  phone was offline, a toast shows the result instead. A sealed amount is never sent to a phone before
  that player has claimed it. The log/sync response gains a `bounties` field with each claim's kind
  and amount.
- **Tick moment:** a bounty claim gets its own beat before Continue: "Bounty! +50", or for a sealed
  one, the seal breaks and the amount counts up. Shares show as "+10 bounty share".
- **Divisions week result:** bounty XP shows in one line, "Bounties +90", next to podium lines.
- **This week's bounties list:** a short list reachable from the map (the Zones sheet gets a
  "Bounties" row), grouped by your tier first.

## Later steps (the agreed order, not designed here)
3. Loss alerts ("Low Tide took the Arch from you"), in the app first, push once installed to the home
   screen, plus borders and "contested now" on the map.
4. The shareable time-lapse of your crew's week, built on crew replay.
5. Clips pinned to walls, after report and block exist.

## Left to the builder
- Copy wording within the lines above (the voice spec applies).
- Marker art: Phosphor duotone placeholders until the art phase.
- Exact query shapes, and whether bounty generation lives in the worker or GymRoom (it needs the
  same layer standings as podiums; reuse `podiumAt`'s approach for "as at endsAt").
- Tests:
  - engine: bounty picking (deterministic, per band, fewest-sends rule, spread across walls, fresh
    walls excluded, too-few-climbs case); the mystery draw from a seed; the claim cap.
  - worker: a first send takes the full reward and a second gets the share; two sends racing pay one
    full reward; a held send claims only after release; hold bounties pay at the close with the guard;
    a void bounty pays nothing; a rerun of the weekly open creates nothing new; bounties exist for
    every gym and band.
  - e2e at 390 px and desktop: the take and near-miss lines after a log; bounty markers on the map;
    the sealed reveal in the tick moment; the bounty line in the week result.
