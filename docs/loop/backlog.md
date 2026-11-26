# Backlog

Ranked: work from the top. The flow order follows the reset slice:

1. Log a climb
2. Tick moment
3. Profile update
4. Map update
5. Divisions
6. Crew

Lap 0 audits the current flow against `bar.md` and fills in its items.

## 0. Setup
- [x] **Local stack.** Get the loop's local worker and D1 running with migrations and the SST seed, so you can sign in locally and log a real climb. Record the exact commands in `README.md`.

## 1. Log a climb (Strava kudos + Duolingo "one lesson counts")
- [x] **Lap 0 audit (390 px, signed in, online).** Done at 03:50. Offline, signed out and desktop are still to do (next item).
- [x] **Bug: the tick moment over-promises.** Fixed lap 3. Logged outside gym hours, it celebrated "+220 points, +20 XP", then the sheet said "Outside hours… no territory" and "+0". The celebration must show the honest outcome. When the gym is closed or the send won't count, show what was saved and why, and no points. Check whether XP is really granted outside hours, and show only what the server grants. Shots: `shots/01-*`.
- [x] **Bug: a flash shows as "Sent" after logging.** Fixed lap 4: the row reads "Flashed". I flashed V0 Purple, and after sync the row read "Sent".
- [x] **Bug: "You" in the wall sheet is the old cobalt blue, not indigo `#6F00FF`.** Fixed lap 5 (wall sheet and gym sheet text now use the `cobalt` token, which is indigo). Indigo means yours. Grep for other cobalt uses of "you". Shot: `shots/02-*`.
- [x] **Fixed lap 6.** The old blue `#2B59C3` was still hard-coded in the map's "yours" faces** (`map/print.tsx` COLOR.c), the wave lead (`GymMap.tsx:241`), the recap card (`worker/src/recap/card.ts`) and the e2e checks in `stack.spec.ts`/`map.spec.ts:942`. Switch them to indigo via the token and update the tests. Leave the app icons (artwork) for the art phase.
- [x] **Consistency: the wall sheet says "Tier 1, this month"** Fixed lap 7 (wall sheet and gym sheet). while the map chips say "Base V0–2". Use the tier name ("Base, this month").
- [x] **Audit the rest:** offline (queue, then sync), signed out (tap Log), and desktop 1280+ for the same path. Done lap 8. Desktop 1440: the sheet opens as a side panel, log and tick work (`shots/07-*`). Signed out: Log is off, "Sign in to log" shows (`shots/08-*`). Offline: covered by the log e2e specs only (the pane can't go offline). Found: contested walls print "yours" indigo even between two rivals, parked as decide #12.
- [x] **Bug: "Saved to your history" has no history to see.** Fixed lap 9 by copy: the tick and sheet now say "Saved", not "Saved to your history". The sends are stored and earn XP, but only counting sends feed Profile (by design: style mastery). Session history (1b) will show them. After 4 sends logged outside hours, Profile still reads "0 sends" and "Send a climb to light your first style". Either count saved-but-not-scoring sends in the Profile total (with a "not scored" note), or change the tick copy until session history exists. Check what the server stores for them. Ties into Session history in 1b.

## 1b. Leg up on Strava and Kaya (owner yes, 2026-11-26)

Work in this order once flow 1's bugs are fixed. Each item is a real build, so give each a short plan in `docs/loop/plans/` before coding: files, tests, done. The owner has already approved the direction.

- [x] **Scout & Lock.** Build it to `docs/superpowers/specs/2026-11-26-scout-and-lock-design.md`. Plan: `plans/scout-and-lock.md`. **Phase A (backend) and B (tick scout step, wall sheet states) done lap 10**; C (helix lighting from locked styles) done lap 11. Known edge: two simultaneous 5th votes, the losing vote 409s but can still feed the lock median. It covers worker, DB migration (local only), API, the tick moment scout step, wall sheet states, XP kinds, and helix style lighting.
- [x] **In-app notifications inbox** (no push yet). Done lap 12; plan `plans/notifications-inbox.md`. Events:
  - your wall was taken
  - a new set is up (with "N climbs to scout")
  - your league week ended
  - a crewmate sent

  Use a bell in the header with an unread dot, and a Strava-style list.
- [ ] **New-set alerts from live Silver Street data (owner yes, 2026-11-26).** *Lap 13: the sync core runs on recorded fixtures (plan, apply, freeze rule, sync_runs, `tools/sync-fixture.ts`); a reset wall shows up in the inbox. Still open, waiting on the owner: the live GraphQL source and the 10-minute cron.* Read-only Plastic GraphQL sync at `set.plastick.rocks/graphql`. Plastic shows publishes before Kaya does. Build the sync per spec `2026-11-22-vekt-design.md` (every 10 min, freeze on failure) against the snapshot's query shapes. It reads its token from `PLASTIC_TOKEN` in `.dev.vars`, and **the owner supplies the token**. Never extract one from a browser session or write to Plastic. Live calls wait until the owner has updated the CLAUDE.md hard rule. Until then, test with recorded fixtures.
- [x] **Session history.** Done lap 14 (plan `plans/session-history.md`); it also shows sends saved outside hours, with the reason. A Strava-style activity list on Profile: one card per session (date, wall, sends, flashes, points), tap through to its climbs. Add a weekly volume line.
- [ ] **Following and a quiet gym feed.** *Parked lap 15 as decide #13: no place yet to find climbers to follow, and comments need a moderation call.* Follow climbers, and a feed of sends from people you follow, plus your crew. Use the reactions we already have as kudos, add comments, no autoplay, and notifications only from people you follow.
- [ ] **Your data.** *Lap 16: Settings (name change) and JSON export done (plan `plans/your-data.md`). Still open: the privacy switch for boards and delete account, which need their own plan (they touch league, crew and board queries, plus a cascade across every player table).* A settings screen with display name, a privacy switch for showing on boards, export (JSON or CSV) and delete account.

## 2. Tick moment (Duolingo lesson complete)
- [ ] Lap 0 audit (once flow 1 is done).
- [ ] **Level-up pulse.** It's specced in `docs/superpowers/specs/2026-11-26-mastery-helix-design.md`, under "After a send". When a logged send levels a style, the tick moment shows "Crimp level 6". Build it to the spec.

## 3. Profile update (Strava You tab)
- [ ] Lap 0 audit.
- [ ] **Real profiles have no grade data.** Helix height falls back to the lit style's rung. Serve the hardest grade from `/me/profile` if the data exists. If it doesn't, park it.

## 4. Map update
- [ ] Lap 0 audit.

## 5. Divisions (Duolingo leagues)
- [ ] Lap 0 audit.

## 6. Crew (Strava club)
- [ ] Lap 0 audit.

## Cross-cutting (when the current flow is blocked)
- [x] **Onboarding offers "Link Kaya", but linking isn't available.** Fixed lap 15: the step is gone; onboarding is 5 steps. It promises past sends will count. Make the step honest: say it's coming later, or hide it behind the existing `KAYA_IMPORT_ENABLED` flag. Never call Kaya.
- [x] **Main JS chunk is 912 KB.** Lap 17: 935 → 738 KB (305 → 244 KB gzip) by lazy-loading every screen but the map. What's left is the map and shared libraries; the helix (932 KB) was already its own chunk. Split routes and lazy-load the heavy screens. Measure before and after.
- [ ] **Stray hex colours and type under 12 px.** Grep `apps/web/src`, then fix them against the tokens.
  - *Lap 17 grep, not yet fixed.* **Under 12 px:**
    - `TabBar.tsx:53` (11 px tab labels)
    - `Profile.tsx:125` (11 px)
    - helix `MasteryHelix.tsx:216`, `HelixOverlay.tsx:180`/`235` (9 px), `NodeSheet.tsx:50`/`58` (10 px)/`103`/`112`
  - **Hex that look stray:**
    - `TickMoment.tsx:245` `#E0A800` and `:289` `#4B00AD`
    - `WeekResult.tsx:78` `#4B00AD`
    - `Profile.tsx:115` and `Board.tsx:107` `#F5F4FA`
    - `Stack.tsx:106/119` `#FFFFFF`
    - map `#F4F3EE`/`#141414` (paper and ink, likely token values written inline)
  - Board medal colours and `Planes.tsx` are the division palette, which is allowed.
  - Each fix needs a before/after look.
