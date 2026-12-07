# Task 2 report: Targets screen, targets on the plan and the board

## Implemented
- `targets.ts` (pure helpers: `targetsOf`, `targetsFor`, `expectedOf`) with `targets.test.ts`.
- `TargetsScreen.tsx` at `/setter/$gym/targets` (admins): gym steppers V0-V10 (higher grades shown when already set), live "40-climb gym" preview chart, per-wall rotation / stretch / "Own spread" toggle with steppers. Own spread off or all-zero sends `gradeTargets: null`.
- `SpreadChart.tsx`: `expected` ticks were already drawn; added `GapLines` ("7 over at V3", "3 short at V4").
- `PlanScreen`: day chart gets ticks from the gym's targets plus gap lines; a picked wall with its own spread shows its own gap lines under its grid.
- `BoardScreen` header: ticks and gap lines. `SetterShell`: "Targets" under Settings (admins only). `api.ts`: `useTargets`, `KEYS.targets`. `routes.tsx`: route.
- Note: the day's chart uses the gym spread only (per the plan); a wall's own spread is applied only to that wall's own gap lines.

## TDD
RED: `npx vitest run src/setter/targets.test.ts` -> "Test Files 1 failed, no tests" (module `./targets` missing).
GREEN: same command -> 5 passed. Full web suite: 89 files, 907 tests passed. `tsc -p .` clean.

## Browser check (Playwright, local stack ports 8873/5273, local D1 state under .wrangler-state/t2, now removed)
- Set gym V3=2, V4=3, V5=2, saved, reload: persisted. Arch own spread V6=1: persisted.
- Plan, Arch V3=10 + Pearl Portside V4=2: ticks drawn, "7 over at V3 / 3 short at V4 / 3 short at V5"; Arch own lines "10 over at V3 / 10 short at V6". Pearl at 3/5/3 with Arch unpicked: no gap lines (cleared).
- Saved that plan; board header shows ticks and the same lines.
- Non-admin (nina, setter role): no Targets or Users menu entry at 390 and 1280; /targets shows "Only an admin can set targets."
- 390 and 1280 px, light and dark: screenshots in docs/screenshots/setter-r2/stage5/ (20 files). Console: no errors or warnings.
- Local-only DB edits: sam made admin, nina added as setter, otp_attempts cleared. Servers stopped, .wrangler-state removed.

## Concerns
- Board compact chart: a tick can sit on the count label of a short bar (cosmetic).
- Wall settings saved here also send rotation/stretch each time (same endpoint as What's due).
- Steppers show V0-V10 only; V11+ appear only when already set (no way to add V11+ from the UI).
