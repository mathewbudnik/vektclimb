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

**Branch:** `claude/setter-r3-data-881f1f`, cut from track M's tip with track A merged in (cc09cf5) and R's 414469a
(`gradeLabelOf` by kind, f8cdb9b). Commits 38d1c0e (plan), 7b53aaf (worker), 97ce2cb (web), b116bc8 and after (fixes,
screenshots). Not pushed.

**Tests:** web 997 (was 987), worker 1417 (was 1396), shared 151, all passing. All new code has tests: `setter-data-climber-view.test.ts` (8),
`setter-data-reports.test.ts` (13), `data.test.tsx` (10). `npm run typecheck` is clean.

**Checked in a browser** (local worker and web, local D1 copy with fake climber activity), screenshots in
`docs/screenshots/setter-r3/data/`:
- Cards at 390 px, desktop and dark. Printed with Playwright to PDF: wide A4 is 16 tags on 2 pages, small Letter 1 page,
  narrow A4 3 pages. The page-1 render shows only grade, band with colour name, QR and wall. A no-backgrounds print
  rendered in grayscale still reads every colour name (`printed-tags-wide-a4-grayscale.png`).
- Export, Reports (Setters, Climbs each / by wall / by setter, Engagement, Feedback everyone / Mine / Graded harder),
  What climbers see. No sideways scroll at 390 px on any of them; no console errors after sign-in.
- What climbers see saved at 20 days through the screen. The public payload (`/api/gyms/sst`) then sends Arch 3's 12
  climbs (set 18 days ago) as `V?` with `gradeNumeric: null` and nothing else grade-derived, while Wave Wall 4's 9 keep
  their grades. Back at Show, Arch 3's grades return. On the signed-out map, Arch 3 lists "12 ungraded climbs"; tapping
  Show lists "V? Orange #1 … Log" per climb with colour dots. The map's wall bubble says "0 climbs, No graded climbs
  here". The only console error is the signed-out `/api/me` 401, which happens with the setting off too.
- Small tags with all four optional fields on (`printed-tags-small-all-fields.png`): the extras fit inside the cut line.
- Points for a send come from the climb's stored grade (`routes/log.ts`), so "points still follow the set grade" holds.

**Not checked:** a real printer and paper; scanning a QR (no decoder on this machine; the QR has a 2-module quiet zone,
the spec asks 4, though the tag around it is white); a phone's print dialog; Safari/Firefox print.

**Things to know:**
- **Owner's call:** with grades hidden, a wall reads "No BASE climbs on this wall right now", its bubble "0 climbs",
  and its climbs sit behind "N ungraded climbs". The plan said climbers would see V?; they do, but only after tapping
  Show. Making the map show V? up front is a climber-screen change outside track C.
- Hidden grades go out as `grade: 'V?', gradeNumeric: null`. The climber map treats them as ungraded (grouped under
  "ungraded climbs", no tier, no points preview), so the setting's wording says "listed as ungraded", not "V?".
  `scout.consensusGrade` still goes out, and the feed, sessions, projects and other reads still show grades. Hiding those
  is a climber-side change outside track C.
- The QR opens the wall on the gym's map (`/?gym=&wall=`); there is no per-climb link on the climber side yet.
- No photo toggle on tags (media is off). Tags print V grades only until R's rope kinds land; the Reports split by kind
  waits on R as well. An age chip on tags and exports is a follow-up for after T.
- The QR library `qrcode-generator` (MIT, no dependencies) changes `apps/web/package.json` and the lockfile.
- The history-import session agreed the Reports split (it adds one History tab entry at the end of `TABS`, holds 0042,
  leaves `reports.ts` alone). Its plan, not yet approved: imported Plastic rows land in `setter_sets` / `setter_climbs`
  with a non-null `plastic_id` as 'past' sets. Once its 0042 merges, add `AND sc.plastic_id IS NULL` to the Setters
  report query (`settersReport` in `setter/reports.ts`). Whether the setting-data CSV (`settingData` in
  `setter/exports.ts`) should include imported history is the owner's call. Spread and Climbs read live `climbs`, which
  imported past sets don't create, so they need no filter. Not added now: the column doesn't exist on this branch. ReportsScreen's `TABS` is an array, so its tab is one added entry.

