# Setter round 3, track C: climber-facing and data

2026-12-07. Task plan for track C of `docs/superpowers/plans/2026-12-07-setter-round3.md` (on `claude/setter-r2-done`, 1f5b22a or later). Branch `claude/setter-r3-data-881f1f`, local only.

## Base

Cut from track M's tip (`claude/setter-r3-media-2d159e`, efce9b9). Then, as the round 3 plan asks ("rebase onto the other, and onto R's first commit"), two merges rather than rebases so M's commits keep their ids:

- track A, `claude/setter-r3-admin-3a2db5` (ddd33c2): wall labels (`WALL_NAME_SQL`), deleted sets, gym settings.
- track R's first commit only, 414469a (`gradeLabelOf(grade, kind)`). The rest of R (wall kind, anchors, migration 0044) is not on this base, so tags and exports label every wall as a boulder wall for now.

## Reports agreement with the history import

Message sent to the history-import session before any edit of `ReportsScreen.tsx`: track C keeps Setters, Spread, Climbs, Engagement and Feedback; history adds one "History" tab with one import and one entry at the end of the tab list. Track C never reads the import's tables. `ReportsScreen.tsx` keeps its tabs in one array and the route accepts any tab name, so their tab really is one line. The shared notes file `setter-history-import.md` named in the plan does not exist in the notes folder.

## Migration 0047

`0047_setter_climber_view.sql`, three columns on `setter_gyms`:

- `hide_grades_days` integer, default 0. 0 = off, N = hide for the first N days of a set, -1 = always.
- `hide_setters` integer, default 0.
- `tag_fields_json` text: the gym's saved tag choices (which optional fields are on, layout). Null = defaults.

A gym with no `setter_gyms` row reads as all defaults; saving upserts the row.

## Pieces, in build order

1. **Shared** `packages/shared/src/setterData.ts`: schemas (climber view, tag settings, feedback, engagement), the Climbs filter and sort (moved from `apps/web/src/setter/reports.ts`, which re-exports them, so the CSV and the screen run the same code), a CSV writer that escapes quotes, commas, newlines and leading `= + - @`, the tag field list as data, and the hidden-window rule.
2. **Worker**
   - `climberView.ts`: GET (staff) and PUT (admin) the two climber settings; GET and PUT (staff) the gym's tag choices; `hiddenGradeSets(db, gymId, now)` for the map read.
   - `routes/gym.ts` (the one climber-side change): the climbs query also selects the set's `started_at`; a climb whose set is inside the window goes out with `grade` "V?" and `gradeNumeric` null, which is how the map already shows an ungraded climb. Only this read changes.
   - `feedback.ts`: per live climb sends, tries, the set grade against climbers' grade (consensus, and scout votes harder / as set / easier), the setter's tags against the styles climbers tagged, reactions on sends. `?mine=1` narrows to the signed-in setter's climbs on the server. Counts only.
   - `reports.ts`: Engagement (last 12 months: active climbers, visits, sends and tries per month, sends by grade, share of live climbs nobody has tried); Setters gains walls set, average climbs per set, most-set colour; Climbs rows carry the setter climb id for the editor link; per-wall and per-setter roll-ups; track A's fixes (deleted sets out, wall labels).
   - `exports.ts`: setting data between two dates as CSV; each report tab as CSV with the same filter and sort as the screen. `Content-Disposition: attachment`. Any staff.
3. **Web** `apps/web/src/setter/data/`: `CardsScreen.tsx` (+ `cards.css`, `tagLayout.ts`: the tag layout as data), `ExportScreen.tsx`, `FeedbackTab.tsx`, `EngagementTab.tsx`, `ClimberViewSettings.tsx`; `apiData.ts`; menu entries Cards, Export, What climbers see (admin).
4. **Tags.** Default: grade (large), a wide band in the hold colour with the colour's name written on it in a white box with black text (so it reads with backgrounds off and in black and white), the QR, and the wall line. Optional, off by default: setters, date set, style, gem. The photo toggle is left out while media is off on the account. The band carries `print-color-adjust: exact`. Layouts wide, narrow, small; A4 and Letter; cut marks.
5. **QR target.** The climber app has no link to one climb. The map opens a wall's sheet from `?wall=<id>` and picks the gym from `?gym=<slug>`, so a tag's QR is `https://vektclimb.com/?gym=<slug>&wall=<wall id>`. Fixed to the live origin so a tag printed from a dev host still works.

## Checks

- Worker tests `apps/worker/test/setter-data-*.test.ts`: climber view settings and roles, hidden window (hidden on day 7, shown on day 8, with a moved clock; always; off), feedback and Mine, engagement counts, CSVs (header row, row count, escaping, report CSV = report rows), and no player id or name in any track C response.
- Web tests for the tag layout, CSV helpers and the tabs.
- Browser at 390 px, desktop and dark: cards chooser and an on-screen A4 sheet, the printed preview as a PDF from Playwright (print media, A4), export screen, Feedback and Engagement tabs, What climbers see. Screenshots in `docs/screenshots/setter-r3/data/`.

## Results

(filled in at the end)
