# VEKT vs Strava and Kaya: competitive audit, 2026-11-26

The goal is to replace both apps for gym boulderers, with VEKT's game on top.

Sources:
- A public-web research pass. No APIs were called and no accounts were used. Items marked "unverified" in that pass are flagged here too.
- A code inventory of the `loop/harden-2026-11-26` branch.

## What each one is really for

| | Strava | Kaya | VEKT today |
|---|---|---|---|
| Job | "Show my friends my workout, beat my segment" | "Log my climbs; see what's new at my gym" | "Take walls at my gym; climb the weekly league" |
| Core loop | Record, feed, kudos | New set, log, grade | Log, territory flips, tick moment, league |
| Moat | Years of history, friend graph, every wearable syncs to it, segments | Gym setter workflow, route database, logbook history | Live territory on real walls (nobody else has it) |
| Money | Subscription, with leaderboards and the year-in-review paywalled (users resent this) | Pro about $60/yr for guidebooks; gyms about $83/mo per location | None yet |

## What they do well that we must match (day-one floor)

| # | Must have | Strava | Kaya | VEKT | Gap |
|---|---|---|---|---|---|
| 1 | Fast per-climb log: default gym, tap, done | — | Users say it's cramped | **Ahead.** Tap once for a send, twice for a flash, one Log per session, offline queue | Attempts count, optional grade vote and note *after* logging |
| 2 | Current gym routes plus "new set" alerts | — | Kaya's strongest hook | **Partial.** Plastic data is a seed snapshot. Live sync and new-set triggers aren't built, and there are no notifications | **Biggest gap** |
| 3 | Feed, kudos, comments, follow | Core | Has it (users find it noisy) | **Crew only.** Four reaction types; no comments, follow or gym feed | Large |
| 4 | Grade consensus that isn't anchored to the setter | — | Weak: voters see the setter grade first | **None.** No grade voting | Open goal |
| 5 | Gym challenges and leagues with live leaderboards | Segments, challenges | Gym leagues for gyms | **Ahead.** Weekly divisions, live territory, zone podiums | Challenges and events |
| 6 | Progress stats: pyramid, volume, sessions, recap | Strong (recap is now paid) | Session summaries | **Partial.** Helix and level; no session history or stats over time | Session view, free year recap |
| 7 | Import history (no empty start) and export | — | Imports others | **None.** The Kaya link is a placeholder, and onboarding still offers it | Import is blocked by the Kaya rule; export is easy |
| 8 | Stable social graph (clubs) | Clubs | Follow | One crew per player | Following |
| 9 | Habit loops: goals, streaks, badges, notifications | Goals (paid) | Unverified | Weekly league only; **no notifications at all** | Large |
| 10 | Fair free tier | Paywall backlash | Pro for outdoor | No paywall | Keep social and recap free forever |

## Where VEKT is already ahead

- **Territory on real walls, live.** Neither app makes a gym session a game you can win or lose this week. Strava segments are the nearest thing, and they're solo times.
- **The tick moment.** A Duolingo-grade payoff for logging, which neither competitor has.
- **Weekly divisions.** A Duolingo-style league, fed by real sends, with promotion and podiums.
- **One-tap session logging that works offline.**
- **No paywall on the social and competitive core.** This is the opposite of Strava's 2025 Year in Sport backlash.
- **The style mastery helix** (once real tags feed it). Kaya has nothing like a style profile.

## What we're missing, ranked by "would someone switch?"

1. **Live gym data and "new set" alerts.** Without them the map goes stale and the game stops. This needs the Plastic sync (Task 17; read-only, per the hard rule) and notifications.
2. **Notifications**:
   - your wall was taken
   - a new set is up
   - your league week ended
   - a crewmate sent your project

   This is the habit engine, and we have none of it.
3. **Social beyond the crew.** Follow people and see a gym feed: who sent what, plus kudos and comments. Keep it quiet by default, since that's Kaya's complaint.
4. **Session history and stats.** "What did I do Tuesday?", a grade pyramid over time, volume per week, and a free year (or season) recap.
5. **Grade consensus.** Vote *before* seeing the setter's grade, then show the gym's consensus. Kaya's known weak spot.
6. **Logging depth, optional and after the tap**: attempts, a note, a video link. Never a form first.
7. **Your data, yours.** Settings, export, delete account, and a privacy control for appearing on boards.
8. **Multi-gym and outdoor.** Later. The pilot is one gym on purpose.

## How we get a leg up (recommendations for the owner)

1. **Win the gym, not the climber, first.** Kaya's moat is that the setting team runs on it. VEKT's pitch to a gym: "your walls become a live game your members check every day". The gym TV, weekly podiums and set banners are things a gym would pay for or promote. *Decide:* is VEKT gym-first (setter tools later) or climber-first?
2. **Make "new set" the biggest event in the app.** A fresh set already has a co-op bar and first ascents (FAs). Add the alert, and a "new set" moment as big as the tick. This is the Kaya hook with a game attached.
3. **Copy Strava's feed, minus the noise.** Crew and following feed, kudos as the reactions we already have, comments, no autoplay, and notifications only from people you follow.
4. **Own grades.** Blind voting before the setter's grade is shown, and a "soft or hard for the grade" consensus on every climb. Climbers argue about grades constantly, and nobody does this well.
5. **Never paywall the game or the recap.** If money comes later, charge gyms (TV, analytics, events) or for deep training analysis, as Strava's backlash suggests.
6. **Import is the switching unlock.** The Kaya link needs your explicit yes under the hard rule. A CSV import from Kaya's own export, if one exists, may avoid calling Kaya at all. That needs checking.

## What goes where

- **The loop can build** (specced, no taste calls): the honest tick moment, flash display, data export, a session-history list in Strava style, and removing the dead Kaya onboarding step or saying "coming soon".
- **Owner decisions:** points 1–6 above, especially gym-first vs climber-first, notifications (which ones, push vs in-app), following/feed scope, and the grade-voting design. These go to `docs/loop/decide.md`.
