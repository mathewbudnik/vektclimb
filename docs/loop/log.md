# Loop log

## Summary
- **Hours and scope.** The loop ran 03:30 to 08:15 Central on 2026-11-26 (with a gap from about 05:05 to 07:50 while the usage limit reset). It covered 19 laps (0–17 plus 10b) and 14 verified commits on `loop/harden-2026-11-26`. Nothing was pushed, merged or deployed. All D1 changes were local only (migrations 0012 and 0013). No Plastic or Kaya requests were made.
- **Flow 1, log a climb, is clean against the bar.** Seven fixes:
  - the tick moment shows only what the server granted
  - a flash reads "Flashed"
  - "yours" is indigo everywhere, with rivals in red
  - tiers are named ("Base")
  - no copy promises a history screen that didn't exist
  - session history now shows sends saved outside hours, and why they didn't score
- **1b leg-up builds, each checked against the real local server at 390 px and 1440 px:**
  - **Scout & Lock**, all three phases: votes after a counting send, the 5-scout lock, XP, wall-sheet states, and helix lighting.
  - **Notifications inbox**: a bell with an unread dot on every tab.
  - **New-set sync core**, on recorded fixtures only. Running it on the real snapshot caught a bug that would have frozen the gym.
  - **Session history** on You.
  - **Settings**, with name change and data export.
- **Cross-cutting fixes:**
  - Onboarding no longer offers Kaya linking, which doesn't exist.
  - The main JS chunk went from 935 to 738 KB.
  - Two e2e specs that earlier laps had broken are fixed.
- **Waiting on you (`decide.md`):**
  - #1–4 and #12, carried over: the "Next up" card, the rank badge, XP unlockables, identical-looking climbs, and contested walls printing indigo.
  - #13, new: where to find climbers to follow, and whether comments need moderation.
  - Whether scoring moves to the consensus grade once a climb locks.
- **Owner to-dos before the live Plastic sync:**
  - Edit the CLAUDE.md line "Never call Plastic's GraphQL".
  - Put `PLASTIC_TOKEN` in `.dev.vars`.

  Until then the sync stays on fixtures, with no client and no cron.
- **Still open in the backlog:**
  - the live Plastic source and its cron
  - Following (parked)
  - the privacy switch and delete account
  - the stray hex and under-12 px type (the list is in the backlog)
  - the flow 2–6 audits
  - the level-up pulse
  - grade data for real profiles
- **Known gaps:**
  - Offline is checked by e2e only.
  - The live WebSocket fails through the Vite proxy locally.
  - The local sync tool can't notify the gym room, so a map area label can stay stale until it recomputes.
  - When two 5th scout votes arrive at the same moment, the losing vote can still feed the lock median.

Newest at the bottom.

| # | Time (CT) | Item | Change | Commit | Shots |
|---|---|---|---|---|---|
| 0 | 03:30 | Branch set up | Base commits for the helix and divisions work. The dev proxy can now target the loop's own worker. | 6d8c28c, 0132569 | — |
| 1 | 03:45 | Setup: local stack | Local D1 migrated and seeded. Loop worker on 8797, web on 5190. Preview sign-in works (AUTH_URL had to match the loop port). Steps are in README. | — | — |
| 2 | 03:52 | Log a climb: lap 0 audit | Full path works on local data (map, area, wall, select, log, tick, sheet). Found 4 bugs and 1 decision; see backlog. | — | shots/01-*, 02-* |
| 3 | 03:42 | Tick over-promise | Tick moment shows only what the server granted: outside hours it shows the Climbs tile and the reason, no points. Checked at 390 and desktop; all API calls 200. Note: the live WebSocket via the Vite proxy fails locally (old, separate). | 3866321 | shots/01-tick-overpromise-after-* |
| 4 | 03:51 | Flash shown as Sent | The wall sheet now remembers each logged climb as sent or flash, and a flashed row reads "Flashed". New e2e test; log specs 35 passed. Checked at 390 and desktop. (No before-shot: the lap-0 audit recorded it in text.) | a177ff7 | shots/03-flash-label-after-* |
| 5 | 03:53 | "You" in old blue | The wall sheet and gym sheet coloured yours with a hard-coded `#2B59C3`; they now use the `cobalt` token (indigo #6F00FF). Checked computed colour rgb(111,0,255) at 390 and desktop; web 209 passed. The same hex remains in the map faces, wave, recap card: new backlog item. | 737012f | shots/02-wall-sheet-before-390.jpg → shots/04-you-indigo-after-* |
| 6 | 03:59 | Old inks on the map | Map print colours (`print.tsx` COLOR), the wave lead and the recap card used the old blue #2B59C3 and old orange #E84A27; now the token values, indigo #6F00FF and red #F15060. E2E expectations updated. web 209, worker 375, map+stack e2e 146 + area rerun 21 passed. Checked the map at 390 and desktop; no element uses the old hex. The recap card is a shareable image, so its colours changed too. | 114b7d9 | shots/01-tick-overpromise-before-390.jpg (map, before) → shots/05-map-inks-after-* |
| 7 | 04:04 | Tier 1 → Base | The wall sheet, gym sheet month line and first-day line said "Tier N"; they now use the tier name the map chips use ("Base, this month", "Base, November", "every wall in Core is open"). Map e2e 116 passed. Checked at 390 and desktop. | c6d1492 | shots/02-wall-sheet-before-390.jpg → shots/06-tier-name-* |
| 8 | 04:08 | Audit: desktop, signed out, offline | Desktop 1440 and signed-out paths work (shots 07, 08). Offline is covered by e2e only. Parked decide #12 (contested walls print indigo between rivals). New bug: Profile shows 0 sends after logs saved outside hours. No code change. | — | shots/07-desktop-1440-*, shots/08-contested-indigo-before-390.jpg |
| 9 | 04:14 | "Saved to your history" with no history | Sends logged outside hours or unverified are stored and earn XP, but no screen lists them, and Profile counts only counting sends (by design). Dropped the "to your history" promise from the tick note and both sheet notices until session history exists. web 209; log+map e2e 151 passed. Checked at 390 and desktop. | c43b1d7 | shots/07-desktop-1440-tick.jpg (before) → shots/09-saved-copy-* |
| 10 | 04:20 | Scout & Lock, phase A (backend) | Migration 0012 (climb_scouts, consensus columns; local D1 only), POST /api/climbs/:id/scout (counting senders only, 5-scout cap, lock in the same batch, +15/+10 XP), 14-day timeout lock in the cron, scout state on GET /api/gyms/:slug, the 30 style ids moved to shared. Built by a Sonnet agent, reviewed. shared 20, worker 385, web 210; tsc clean. Live: 319 climbs carry scout data; an outside-hours send gets 403 not_eligible, a bad vote 400. No UI yet. | 037ed83 | — |
| 10b | 04:30 | Scout & Lock, phase B (UI) | Tick-moment scout step (Softer / As set / Harder, 6 likely styles + More, skip) and wall-sheet "Scout: n of 5" / "Confirmed V3" / "Climbers say V4 (set V3)". Built by a Sonnet agent. The real-path check found 2 bugs the mocked e2e missed: the step never showed after a first send (it trusted the server's pre-send canScout), and the sheet didn't refresh after a vote. Both fixed; the e2e default is now canScout false. Checked against the local server at 390 and 1440 (Harder + Crimp → +15 XP, row then reads "Scout: 1 of 5", no second vote offered). web 218; log+map e2e 157 passed. | 7acb762 | shots/10-scout-* |
| 11 | 04:48 | Scout & Lock, phase C (helix) | Profile now sends `styleSends`: per unique counting climb, the locked consensus styles (or your own vote before a lock), unioned with tag buckets, each climb counted once per style. The helix lights from it, falling back to the old buckets. Also fixed "1 sends" plurals on the helix and node sheet. Built by a Sonnet agent, reviewed. shared 20, worker 386, web 219; profile + mastery-helix e2e 28 passed. Checked against the local server at 390 and 1440: after a Crimp scout, Profile reads "Hold specialist", Holds 100%, "1 send". | 4ccbe64 | shots/11-helix-scout-* |
| 12 | 05:03 | Notifications inbox (1b) | A bell in the Map, Divisions, Crew and You app bars with a red unread dot, opening a Strava-style list at /inbox. Items are derived at read time (walls you lost, new sets with climbs left to scout, finished league weeks, crewmates' counting sends); the only new column is players.inbox_seen_at (migration 0013, local D1 only). Opening the list marks it read. hold names moved to shared so the worker can write "V4 Purple". Built by a Sonnet agent, reviewed; I left already-scouted climbs out of the scout count. worker 394, shared and web green; tsc clean; inbox e2e 10 + map/stack/crew/profile 205 passed. Local check at 390 and 1440: 6 unread new sets, then the dot clears. Local data only has new sets; the other three kinds are covered by worker tests and e2e. | 087671d | shots/12-inbox-* |
| 13 | 07:56 | New-set alerts: sync core on fixtures (1b) | `src/sync/` plans a Plastic snapshot against D1: per wall it lists added, removed and ascent-count changes, and resets the wall when at least half its climbs vanish and new ones arrive (bank, then a new set, using the existing lifecycle functions). It freezes with no changes on a malformed or empty snapshot, or when more than half the gym's climbs vanish with no replacements. Every run writes sync_runs. No GraphQL client, no Plastic request, no cron: CLAUDE.md still forbids it and there is no token. Built by a Sonnet agent, reviewed. The real-data check caught 2 bugs: 5 real SST climbs carry a bare-number tagIds, which froze the whole gym (now normalised), and the local tool wrote to a fresh D1 instead of wrangler's v3 state (fixed). The inbox also listed ended sets; now only live ones. worker 407; tsc clean. Local check: `tools/sync-fixture.ts --local --reset-wall Arch --climbs 8` → "New set on Arch, 8 climbs to scout, just now" with the unread dot, at 390 and 1440. Known: the local tool can't notify the gym room, so the map's area label stays stale until it recomputes. | b9973fa | shots/13-sync-* |
| 14 | 08:01 | Session history (1b) | A "Sessions" section on You: a weekly sends line for the last 8 weeks (indigo, labelled for screen readers), then one card per gym-local day with walls, sends, flashes, XP and how many didn't score; tap a card to see its climbs ("V0 Purple on Arch. Flashed. Not scored: outside hours"). New GET /api/me/sessions groups by the gym's timezone (America/Chicago), 12 weeks back. This also closes lap 9's gap: sends saved outside hours are now visible. Built by a Sonnet agent, reviewed; I fixed the chart's first label ("8 weeks ago" → "7 weeks ago", since the last point is this week). worker 415, web 222, shared 20; tsc clean; sessions + profile e2e 26 passed. Local check at 390 and 1440: today's session, 11 sends, 2 flashes, 8 not scored, +30 XP; no console errors. | 352743d | shots/14-sessions-* |
| 15 | 08:04 | Kaya onboarding promise; Following parked | Following (1b) needs product calls, so it's parked as decide #13: there's no climber card or search to put Follow on, and comments need a moderation call. Took the cross-cutting Kaya item instead. Onboarding step 3 said "Link your Kaya account and your past sends count… you can do it later from your profile", but linking is off (KAYA_IMPORT_ENABLED false) and Profile has no link. The step is removed; onboarding goes sign in → profile → 3 how-to panels (5 steps). /link-kaya stays as a placeholder for old links. No Kaya call. Onboarding e2e 10 passed at 390 and desktop; tsc clean. Shots from the e2e run (the local preview user already has a profile). | 390570a | shots/15-kaya-step-* |
| 16 | 08:09 | Your data, first slice (1b) | A Settings screen, opened from a link next to Sign out on You, with a back button. Your name: rename with the same moderation as onboarding, then "Saved" (errors show inline). Your data: "Download my data" saves vekt-export-YYYY-MM-DD.json with your own ascents, XP, scouts, reactions, league weeks and banners (no email, nobody else's rows). Privacy and delete are left for their own plan. Built by a Sonnet agent, reviewed; I renamed the section from a second "Display name" to "Your name". worker 421, web 222; tsc clean; settings + profile e2e 28 passed. Local check at 390 and 1440: Settings → Saved → download (11 ascents, 4 XP rows, no email) → Back returns to You; no console errors. | 17b572e | shots/11-helix-scout-after-390.jpg (You, before) → shots/16-settings-* |
| 17 | 08:13 | Main JS chunk; two e2e specs I'd broken | Every screen except the map (the landing screen) now loads on first visit via TanStack's lazyRouteComponent, preloaded on hover/touch. Main chunk 935 → 738 KB (305 → 244 KB gzip, −20%); Divisions, Crew, You, Inbox, Settings, Onboarding and TV are 3–23 KB chunks. The full e2e run (300 passed) found 6 failures that also fail without the split, both mine from earlier laps: shell.spec still clicked the removed Kaya "Skip" (lap 15), and division-ranks.spec didn't mock the bell's /api/me/inbox and You's /api/me/sessions (laps 12, 14), so a 404 hit its console check. Both fixed; those specs 14/14. Local check: Map → Divisions → Crew → You → Map → bell at 390 and 1440, every screen loads, no console errors. | 85bb8e3 | shots/17-split-* |
