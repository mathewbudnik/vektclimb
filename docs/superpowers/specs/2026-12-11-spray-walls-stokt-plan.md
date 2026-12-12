# Spray walls: finishing the Stōkt rebuild (plan, waiting for the owner's yes)

Source: the owner's 129 s recording of Stōkt at Momentum (no narration), compared with `origin/main` at PR #83 by reading the code. Stills with other people's faces stay outside the repo, in the session notes folder. The recording never opens the create-a-climb flow, the filter sheet, the leaderboard or the full stats page.

Mockups (390 px): `docs/screenshots/spray-stokt-2026-12-11/mockups-390.png`.

## Stōkt next to VEKT

| Stōkt screen or feature | VEKT today |
|---|---|
| Gym switcher with favourites | Present (gym picker) |
| Walls tab: each wall with its climb count | Partial: a plain row per wall on the Gym page |
| Climb list: search, filters, sort, cards | Present |
| Problem page: photo, previous/next, foot rule, grade vote, sends, tick, like, activity, comments, setter, date, description | Present |
| Problem page: Add to List, Save | Built (S7), never checked in a browser |
| Numbered holds (the setter's order 1, 2, 3) | Missing |
| Gym home: Leaderboard | Missing |
| Gym home: Liked / Sent / Saved / My climbs | Partial: filters inside one wall |
| Gym home: recent climbs across walls, new-climb activity | Missing |
| Gym home: lists from other climbers | Partial: gym lists and link-only personal lists |
| Gym home: popular setters, styles tiles, climbers at your gym | Partial (setter and style filters, follow) or missing |
| Wall info: photo, angle | Present |
| Wall info: problem, climber and send totals; dimensions; admins | Problem total only |
| Profile: follow, stats | Present in part; follower counts not checked |
| Profile: list grid (Saved, Sent, Liked, Created, own lists) | Missing |
| Activity: week / month / all time, hardest send and flash, dated log | Partial: 30 days / 3 months / all, session pages |
| Grade scale setting (Hueco / Font) | Missing (V only) |

## How spray walls fit the app

- **Getting there:** the Gym tab, which already has a Spray walls section. No new tab, no change to the bar or the Map.
- **Sessions and feed:** already one post per climber per gym per day, with spray sends and gym climbs in the same post, so 30 spray sends never make 30 posts. Missing: the post doesn't say any of it was spray, and session rows name the wall instead of the problem.
- **New problems:** shown on the Gym page, never posted to the feed.
- **Profile and stats:** spray sends already count in the pyramid, bests and weekly goal. Add a Spray filter so the two can be read apart.
- **The game:** spray sends stay out of territory, XP and grade badges.

## Build order (one pull request each)

1. **Check what already shipped.** Click through lists, saves and benchmarks (live since PR #83, unchecked) and fix the open review findings, starting with lists on a retired wall that count toward the 50 cap and can't be deleted.
2. **Gym page spray section** (mockup 1): wall cards with photo and count; Sent, Liked, Saved, Set by you across both walls; new problems; lists.
3. **Sessions, feed, profile** (mockup 2): "9 on the spray wall" on the post, problem names on session rows, Spray filter in stats, spray lists on You.
4. **Leaderboard** (mockup 3) and **numbered holds**.

Not planned: popular setters, style tiles, a climber directory, wall dimensions and admins, Font grades, Stōkt's orders and Pro pages.

Files: `spray/`, `gympage/`, `sessions/`, `feed/cards/` and their worker routes. Nothing in `screens/Map.tsx`, the Log screen or `setter/`. Step 3 touches You, so it goes after PR #84 lands.

## Questions, each with the default I'd build

1. **Leaderboard:** this month and all time, each problem counted once, private accounts left out. Yes?
2. **Feed:** one post a day with a spray line inside it, rather than a separate spray post. Yes?
3. **Old problems:** nothing carries over from Stōkt (the recording shows about 2,400 problems and 5,900 sends), so walls start empty. An import would need an export from Stōkt. Start empty?
