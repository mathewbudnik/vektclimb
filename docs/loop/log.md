# Loop log

Newest at the bottom. The final lap writes a summary here at the top.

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
