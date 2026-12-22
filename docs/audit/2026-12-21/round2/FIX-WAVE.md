# Round two: fix wave after the whole-branch reviews (2026-12-22)

Combined branch: `claude/audit-r2` = `claude/audit-all` + r2-worker, r2-climber, r2-setter-spray, r2-infra, privacy-location. Local only.

## Fixed
- Worker: reports trust check filters deleted sends and counts game-off gyms (f185ee33); publish with `finishedOnly` answers 400 `whole_sets_only`, dead paths removed (b9047f25, 44ddd3ab); hand-back clears sync state before and after (38779488); a CHECK failure that is not the hourly cap is an error (9fcf9ff9); `deploy:preview` removed (f3bd6a8a).
- Climber: Map.gameOff router mock (7288f31b); stale walk Back in the climb sheet, new `climbsheet/walk.ts` (d53cff1b); held player at /settings/delete only gets Close (5e06d1f3, c59ac79d); error reports go to the API base with no token or cookie (0ea57789); comments send a client id (1fccea44).
- Setter: `{allNative:true}` on push off (b772b57a); /fix/$date redirects to the day (d2fc2cac); Plastic access probe admins only, per user (7262d61e); plan save lands on the board only with walls (ce891411); day poll backs off 4 s to 8 s after a quiet minute (de6780f8); ProblemSetter back step test (fa171e1e).
- Tests and build: comeBack helper and closing-menu wait in specs (94cbc041, efa33a4f); browser suite reads tools/build-flags.sh (1f7a9852); --project parsing (a952bb0b); TestFlight doc (a5ea8e5c); root deploy:preview removed (dc935ed8).
- After merge: Google Fonts tags removed, typeface bundled only; policy line removed; font test updated.

## Facts checked
- Terms: the client sends no version; the server stamps its own TERMS_VERSION. An old phone build shows its bundled older text but the agreement is stored as the new version. No agree loop.
- Host gate: nothing inside the worker calls its own /api over HTTP; the live socket and auth callbacks use the AUTH_URL host; the phone app's socket goes through the native shim to the API base.
- Trial merges of every pair of branches, and with `claude/zoom-landing`, are clean.

## Still open
- map.spec.ts "All areas" camera test fails on old-mobile only (predates the audit).
- map-states-shots.spec.ts two offline shots fail with SHOTS=1 on live flags (predates the fix wave).
- 48 specs moved to the old-shell projects: live map-first settings, delete account, privacy, logging, check-in and notifications have no browser test.
- Day-publish and single-climb-publish routes still exist on the server with no web caller.
- Unit checks after merge: web 4,197, worker 3,188, shared 538, typecheck clean.
