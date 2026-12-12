# Territory at the core: every log feeds the game (design)

Owner, 2026-12-12: "I want to tie the territory game and have that being like a kind of a driving thing, like a driving interaction with the app itself. I feel like Kaya is just like a logging app. So if we can turn it … more into … the original idea, like the Duolingo kind of gamified sort of logbook that tracks like your climbing progression … make sure the territory game is like well ironed out into the project." The owner left the calls to Claude overnight. Status: Claude's plan, for the owner to veto in the morning.

## What this reverses

- **kaya-rebuild-map §7.1 (owner, 2026-12-09):** "the game as its own mini game you opt into", with core screens kept game-free. Reversed: the game runs through the core screens again, behind the same `useGameOn()` switch. The game-off paths stay exactly as they are, so a gym can still run without it.
- **The climb page's header comment** ("A core screen: no XP, territory … whether the game is on or off"). With the game on, the climb page now says what a send did to the wall.
- **DESIGN.md rows:** "Wall sheet & log" and "Tick moment" now cover the climb page and the Log list too. The DESIGN.md text is updated once the owner agrees to this plan, not before.

Unchanged: Crown the gym (2026-12-05), the game-feel rules (DESIGN.md, 2026-12-03), and the 2026-12-02 rule that a new word must replace an old one.

## The one rule: the game never slows logging

The Kaya-style flow from #88 stays as it is: Log tab, then the list, then the climb, then **Log send**, then **Done**.

- **Same taps with the game on or off.** Nothing new comes before Done. No step, no question and no confirm is added.
- **Numbers come only from the server's answer**, never from a guess on the phone. While the answer is pending, the page shows the saving line it shows today.
- **Only three things take the whole screen** (DESIGN.md "Game feel"): taking a wall from someone, a new grade, and promotion. Everything else is one line on the page you are already on.
- **Tests guard this:** the climb page's Log send flow has the same tap count in game-on and game-off tests, and nothing renders between Done and the saved state.

## What a send does, step by step (game on)

| Step | Where | What the climber sees | Built? |
|---|---|---|---|
| Choosing a climb | Log list | Each row says what the wall's race needs from you: "Yours", "1 send takes it", "Open". The wall you picked carries the full race line under the list title. | **Step 2** |
| Opening the climb | Climb page | The wall's race in one line beside "Your history" ("Lena holds Hummingbird 11 · 2 sends take it"). | Step 3 |
| Done | Climb page | The sheet closes as today. The server answers, then one line: "+40 XP · You hold Hummingbird 11", "+40 XP · 1 more send takes Hummingbird 11 from Lena", or "Saved · walls need a same-day check-in". | **Step 1** |
| A take | Climb page | The existing capture moment (Crown step 2): "You took Hummingbird 11 from Lena", the numbers, and what she needs to take it back. One Continue. | **Step 1** (reuse) |
| On the map | Map | The wall changes ink. This works today through the live socket. | Built |
| The day | Session pill | "Today's session · 3 sends · 2 of 3 goals" (see Quests). | Step 4 |
| The week | You, Divisions | Streak and goal ring (#34), weekly hold XP, the Divisions rank. | Built |
| The feed | Feed | The session post's title says what you took ("Took Arch 2 and Geo 20"), the line the feed spec already defines. | Step 6 (check) |

## How this maps to Duolingo and Strava (no invented mechanics)

| Duolingo or Strava | VEKT | Status |
|---|---|---|
| Lesson complete: XP, then the streak | The climb page's result line; the capture moment for a take | Step 1 |
| Strava segment: your time against the KOM, "X to take it" | The race line, "2 sends take it", on the Log list and the climb page | Steps 2–3 |
| Strava weekly streak, Duolingo daily goal | The weekly session goal and streak on You (#34). Climbers don't climb every day, so the week is the unit, as Strava does it | Built |
| Duolingo daily quests (three, reset daily) | **Today's goals:** three per gym day, reset at the gym's midnight, read from the day's sends: log 3 sends, send one at your grade, and move up on a wall (take it, or close the gap). Shown on the session pill. They sit under the existing word "goal" (a weekly goal and today's goals), so there is no new noun. | Step 4 |
| Duolingo path (units in order, the next one lit) | **Grade path** on You: one row per grade from your easiest to one above your hardest. Each grade has three marks, Sent, 5 sends and Flash (as Kaya's per-grade level badges do). The next mark is lit with its count: "V5 · 3 of 5 sends". It is built from the progress pyramid data that's already there. It replaces the pyramid as the section's lead, and the pyramid moves under it. | Step 5 |
| Duolingo leagues | Divisions, with weekly hold XP feeding them | Built |
| Duolingo league promotion screen | The promotion moment (one of the three full-screen moments) | Built (WeekResult) |
| Strava Local Legend | Regular titles (Crown spec §2) | Crown step 4, not here |
| Strava activity feed | One post per session, with take lines | Built; step 6 checks it with the game on |

## Celebration moments

Unchanged from DESIGN.md:
- **Full screen:** a take from a real climber (capture moment), a new grade, a promotion.
- **One line:** everything else (+XP, held, behind, a goal met).
- **Haptics:** a tap on a take only.
- **Motion:** Remix icons already in the app only. No new shapes, glow, confetti or emoji.

## Turning the game back on

Production runs `GAME_OFF_GYMS="*"`. **Recommendation:** once steps 1 to 3 are merged and checked signed in on the live site, set `GAME_OFF_GYMS="memorial,katy"`. That turns the game on at Silver Street only, the pilot gym, where pads, walls and the crown are set up.
- It is one variable in `apps/worker/wrangler.jsonc`, then `npm run deploy`.
- No migration.
- It's the owner's call. Nothing in this branch changes it.

Two things to know before flipping it:
- **Sends logged with the game off never took territory.** Every wall starts open, and game characters hold the starter walls (Crown §5). The first week is a race.
- **A send only counts for territory with a same-day check-in** or a position at the gym (`routes/log.ts`). On the live site, location must be allowed. With the emailed sign-in code still off, only Google sign-in works.

## Build order (one PR each, small)

1. **The climb page says what the send did.** The worker adds an optional `walls` field to the log answer: the touched walls' layer after the send, from the GymRoom diffs it already computes. Older answers still parse. With the game on, the climb page shows one result line from the server's answer and plays the existing capture moment on a take. Game off: unchanged. No migration.
2. **Stakes on the Log list.** With the game on, each row ends with the wall's state for you (Yours / N to take / Open), from the live layers the Map screen already holds. The picked wall's title gets the race sentence. Game off: unchanged.
3. **The race on the climb page before logging.** One line beside Your history, read from the gym's live state.
4. **Today's goals** on the session pill, and a goal-met line after Done.
5. **Grade path** on You.
6. **Game on at Silver Street.** Config only, the owner's call. Then a signed-in click-through on the live site.
7. **Feed take lines,** checked with the game on. Fix only what is missing.

## Left out on purpose

- No new tab and no new screen. The game lives in Log, the climb page, the map and You.
- No sounds, mascot, confetti or emoji.
- No change to how points, tiers or XP are calculated.
