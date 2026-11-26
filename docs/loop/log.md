# Loop log

Newest at the bottom. The final lap writes a summary here at the top.

| # | Time (CT) | Item | Change | Commit | Shots |
|---|---|---|---|---|---|
| 0 | 03:30 | Branch set up | Base commits for the helix and divisions work. The dev proxy can now target the loop's own worker. | 6d8c28c, 0132569 | — |
| 1 | 03:45 | Setup: local stack | Local D1 migrated and seeded. Loop worker on 8797, web on 5190. Preview sign-in works (AUTH_URL had to match the loop port). Steps are in README. | — | — |
| 2 | 03:52 | Log a climb: lap 0 audit | Full path works on local data (map, area, wall, select, log, tick, sheet). Found 4 bugs and 1 decision; see backlog. | — | shots/01-*, 02-* |
| 3 | 03:42 | Tick over-promise | Tick moment shows only what the server granted: outside hours it shows the Climbs tile and the reason, no points. Checked at 390 and desktop; all API calls 200. Note: the live WebSocket via the Vite proxy fails locally (old, separate). | 3866321 | shots/01-tick-overpromise-after-* |
| 4 | 03:51 | Flash shown as Sent | The wall sheet now remembers each logged climb as sent or flash, and a flashed row reads "Flashed". New e2e test; log specs 35 passed. Checked at 390 and desktop. (No before-shot: the lap-0 audit recorded it in text.) | see next | shots/03-flash-label-after-* |
