# Strava pass, step 4b: the Map HUD and the sections sheet

Spec: `docs/superpowers/specs/2026-12-06-strava-pass-design.md`. Divisions, You and the feed are already in the pass; match them. The map's floor art (halftone, paper grain, walls) stays as it is.

## Global constraints

- Change classes and icons only. Keep every `data-*` attribute, `aria-*` attribute, role, accessible name and visible text a test reads. Behaviour does not change.
- Type: Chivo 400/500/600 only (`font-medium` / `font-semibold`; never `font-bold`, `font-extrabold`, `font-black`, and no `<b>` that renders bold). Sizes: screen heading 22, body and row names 15, meta 13. No `uppercase`, no `tracking-[…]`.
- Icons: `RemixIcon` from `design/remixIcons.tsx`. The close X is `<RemixIcon name="closeSmall" className="size-6" />` (Remix `close-line`, already in `REMIX`).
- Leave untouched: `IsoWall`, `Dither`, `FloorLines`, `FloorZones`, `print.tsx`, `WallSheet.tsx`, the paper-grain overlay in `screens/Map.tsx`, and the floating cards' shape (`ClimbTile`, `IndividualKey`, `MapKey` keep `rounded-xl` + hairline + small shadow: DESIGN.md asks for that shape).
- Run `npm run typecheck -w apps/web` and `npx vitest run` in `apps/web`. Commit with a clear message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Task 1: the switch, the log ask, the toast, the cards' type

Files: `apps/web/src/design/Segmented.tsx`, `apps/web/src/screens/Map.tsx`, `apps/web/src/map/ClimbTile.tsx`, `apps/web/src/map/CrewMapKey.tsx`.

1. `Segmented` (the old black Crew/Individual pill; also used by `sessions/GoalSheet.tsx`): the track stays `h-11 rounded-full bg-tile ring-1 ring-inset ring-hair-strong` but drops `shadow-sm`. Each button: `text-[13px] font-medium sm:text-[15px]` (was `text-[12.5px] font-bold sm:text-[14px]`). The inner span: on → `bg-bg text-yours font-semibold shadow-[0_1px_3px_rgb(0_0_0/0.12)] ring-1 ring-hair`, off → `text-fg-muted`. (Was on `bg-fg text-bg`, off `text-fg`.) The picked segment reads as a raised white (dark: near-black) thumb with accent text: the accent marks what's selected, nothing is black-filled.
2. `screens/Map.tsx` log ask (`data-log-ask`): the box `border border-hair-strong bg-tile pl-4 text-[15px] font-semibold` becomes a pill `rounded-full bg-bg pl-5 text-[15px] font-medium shadow-[0_0_0_1px_var(--hair),0_1px_3px_rgb(0_0_0/0.12)]` (the same edge as the map's round tool buttons); its hand-drawn X becomes the Remix close icon above at `size-5`.
3. `screens/Map.tsx` bounty toast (`data-bounty-toast`) lines: `text-[16px] font-bold` becomes `text-[15px] font-semibold`.
4. `ClimbTile.tsx`: the name `text-[14px] font-extrabold` becomes `text-[14px] font-semibold`; the count `<b className="font-bold tabular-nums">` becomes `<span className="font-semibold tabular-nums">`.
5. `CrewMapKey.tsx` legend: `rounded-md bg-tile/85` becomes `rounded-full bg-tile/90 px-3` (replacing `px-2`), so the legend is the same pill shape as the switch beside it.

## Task 2: the sections sheet and the map states

Files: `apps/web/src/map/GymSheet.tsx`, `apps/web/src/map/MapStates.tsx`.

1. Every heading `text-[28px] leading-[1.15] font-semibold tracking-[-0.01em]` becomes `text-[22px] leading-[1.2] font-semibold` (GymSheet three places, MapStates one).
2. Every row name `text-[16px] font-medium` becomes `text-[15px] font-medium`.
3. GymSheet's hand-drawn close X (`<svg viewBox="0 0 16 16" ...>`) becomes the Remix close icon (`closeSmall`, `size-6`).
4. Anything else in these two files that breaks the global type rules gets brought into them; report what you changed.
