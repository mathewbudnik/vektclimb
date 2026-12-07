# Strava pass, step 4a: the log sheet and the wall sheet

Spec: `docs/superpowers/specs/2026-12-06-strava-pass-design.md` (sections Type, Icons, Controls, Layout, Keep out). Divisions, You and the feed are already in the pass; match them.

## Global constraints

- Change classes and icons only. Keep every `data-*` attribute, `aria-*` attribute, role, accessible name and visible text a test reads, unless a task below says otherwise. Behaviour does not change.
- Type: Chivo 400/500/600 only (`font-medium` / `font-semibold`; never `font-bold`, `font-extrabold`, `font-black`). Sizes: screen heading 22, body and row names 15, meta 13. No `uppercase`, no `tracking-[…]` letter spacing on labels.
- No cut corners (`clipPath: polygon(...)`), no `rounded-xl`/`rounded-2xl` boxed panels, no `border-2`.
- Buttons: primary is `.vekt-cta` (indigo pill, already styled in `styles/*.css`); a choice or toggle is `.vekt-chip` with `aria-pressed` (already styled: hairline pill, accent tint when pressed). Do not edit the shared CSS.
- Icons: `RemixIcon` from `design/remixIcons.tsx` (Remix Line). Add a path to `REMIX` only when needed, from Remix Icon 4.3.0, Line variant.
- Do not touch the tick moment's gauge hero in `log/SendGauge.tsx` (numbers, ruler, Level-up plate, halftone behind the helix): it is an open owner decision.
- Run `npm run typecheck -w apps/web` and `npx vitest run` in `apps/web` for the files touched. Commit with a clear message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Task 1: wall sheet (`apps/web/src/map/WallSheet.tsx` and `apps/web/src/design/remixIcons.tsx` only)

1. Wall name heading: `text-[28px] leading-[1.15] font-semibold tracking-[-0.01em]` becomes `text-[22px] leading-[1.2] font-semibold`.
2. The close button's hand-drawn X SVG becomes `<RemixIcon name="closeSmall" className="size-6" />` (Remix `close-line`, already in `REMIX`).
3. Row chips: replace `VektGlyph` icons with Remix Line icons. Add two paths to `REMIX`:
   - `check`: Remix `check-line` — `M9.9997 15.1709L19.1921 5.97852L20.6063 7.39273L9.9997 17.9993L3.63574 11.6354L5.04996 10.2212L9.9997 15.1709Z`
   - `flash`: Remix `flashlight-line` — `M13 9H21L11 24V15H4L13 0V9ZM11 11V7.22063L7.53238 13H13V17.3944L17.263 11H11Z`
   The main chip shows `check` for `sent` and `flash` for `flash` (`className="size-4"`); the "Flash" side toggle shows `flash`.
4. The footer Log pill (`vekt-cta`) drops its `VektGlyph name="send"` icon: text only.
5. Remove the `VektGlyph` import if unused afterwards.
6. Row name `text-[16px]` becomes `text-[15px]`; the "more climbs" fold label `text-[16px] font-medium` becomes `text-[15px] font-medium`.

## Task 2: tick moment rows (`apps/web/src/log/TickRows.tsx`, `apps/web/src/log/TickMoment.tsx`)

1. `LABEL` becomes `'text-[13px] text-fg-muted'` (sentence case; the label strings are already sentence case).
2. `GAIN` becomes `'text-right text-[17px] leading-none font-semibold text-fg tabular-nums'`.
3. `Row` value: `text-[17px] font-extrabold` becomes `text-[15px] font-semibold`.
4. `Title` (the piece name): `text-[13px] font-extrabold tracking-[0.12em] text-yours uppercase` becomes `text-[15px] font-semibold text-fg` (accent never goes on headings).
5. `Head` status word: `font-extrabold text-yours` becomes `font-semibold text-yours` (the status is your own result, accent stays).
6. `SendsLine`: `text-[24px] leading-tight font-black` becomes `text-[22px] leading-tight font-semibold`. The Flash tag loses the yellow cut plate: `TAG`/`TAG_CUT` are replaced by plain text `text-[13px] font-medium text-fg-muted` reading "Flash" (keep `data-send-flash`). The "N sends" count keeps `data-tick-tile="Climbs"` and uses `text-[13px] text-fg-muted`.
7. TickMoment's Continue button: `vekt-cta h-14 w-full shrink-0 text-[17px]` becomes `vekt-cta h-12 w-full shrink-0 text-[15px]`.

## Task 3: tag step and check-in (`apps/web/src/log/TagStep.tsx`, `apps/web/src/log/CheckInStatus.tsx`)

1. The section box `rounded-2xl border-2 border-hair p-3` becomes `border-t border-hair pt-3` (no box; a hairline above, like every section).
2. `CHOICE` and `CHIP` become pills on `.vekt-chip`: `CHOICE = 'vekt-chip text-[15px]'`; `CHIP = 'vekt-chip min-w-0 flex-auto px-3 text-[14px]'`. `chosen()` is no longer needed for colour (`.vekt-chip[aria-pressed=true]` draws the selected state); remove it and keep `aria-pressed` on every choice. Make sure the three-suggestions-plus-More measuring still works (the `truncate` span stays).
3. ChipRow label `text-[13px] leading-4 font-bold text-fg-muted` becomes `text-[13px] leading-4 text-fg-muted`.
4. "Send scout": `vekt-press min-h-11 flex-1 rounded-xl bg-indigo px-3 text-[15px] font-bold text-white disabled:opacity-50` becomes `vekt-cta flex-1 text-[15px]`.
5. The headline `text-[16px] font-semibold` lines become `text-[15px] font-semibold`.
6. CheckInStatus: only bring any `font-bold`/`uppercase`/`tracking` there into the rules above; it is already mostly in the pass.
