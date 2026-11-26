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
- [ ] **Lap 0 audit.** Click through: map, then a wall, then tap climbs, then log. Check offline and signed out too. Check every line of the bar at 390 px and on desktop, and add one item below per failure.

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
- [ ] **Main JS chunk is 912 KB.** Split routes and lazy-load the heavy screens. Measure before and after.
- [ ] **Stray hex colours and type under 12 px.** Grep `apps/web/src`, then fix them against the tokens.
