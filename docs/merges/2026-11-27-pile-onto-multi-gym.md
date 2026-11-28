# Merge notes (pile onto multi-gym)

Rule: trunk (ours) wins; the pile's net change is layered on top.

## Design-conflict calls
- Stack.tsx division tabs: kept the trunk's rounded crest tiles (divisionFrameStyle); dropped the pile's underlined-tab variant. Pile's live layers/viewer wiring (gym state query, useCrew) kept and made slug-based.
- Planes.tsx: the trunk had no changes the pile lacked (tier materials and crest were in both), so the pile's rework was taken whole: aligned column, focus scale, dimming, live layer ink via inkFor/zoneInk.
- Crew.tsx roster rows: trunk's userId walls lookup, 28px crest and PersonMenu kept; pile's emblem glyph and title added. Wall section title keeps the trunk's "at {gym}".
- WallSheet.tsx: trunk's wrong-gym flow and flash/sent state kept; pile's `.vekt-cta` on the Log button layered on.
- print.tsx: trunk's indigo/red COLOR kept; pile's LIVE_INK added. GymMap imports both COLOR and inkFor.

## Dropped as stale
- Worker (crew.ts, me.ts, league.ts) and shared (api.ts, index.ts) hunks: the pile held single-gym (GYM_SLUG) versions of code the trunk made multi-gym (names privacy, userId on heldWalls, gym-scoped XP, extra exports).
- router.tsx: the pile's removal of inbox/settings/restore routes; its duplicate MasteryProto lazy block (trunk already has it).
- Board.tsx: the pile's removal of PersonMenu/useNameFor.

## Pre-existing failures
None. All workspaces' unit tests pass.
