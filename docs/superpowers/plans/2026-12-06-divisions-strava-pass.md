# Divisions with the Strava pass: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/stack` (Divisions) to the approved Strava-pass mockups: plain header, label-over-number stats, a goal line, underline week tabs, plain ranked rows, an all-divisions sheet behind the header crest, and a plain WeekResult.

**Architecture:** `Stack.tsx` owns data (this-week board for the header, chosen-week board for the list) and layout (desktop keeps `Planes` beside the board; phones have no stack). `Board.tsx` renders header → stats → goal/sign-in → band → tabs → list. `LadderSheet.tsx` becomes `DivisionsSheet.tsx`, a bottom sheet of nine plain rows. `model.ts` gains a pure `goalLine()`.

**Tech Stack:** React 19, Tailwind v4 tokens (`apps/web/src/styles/tokens.css`), motion/react, Vitest, Playwright (projects `mobile` 390×844 and `desktop` 1920×1080).

**Spec:** `docs/superpowers/specs/2026-12-06-strava-pass-design.md` § "Divisions with the pass"; mockups `docs/superpowers/specs/strava-pass/divisions.html`, `divisions-signed-out.html` (+ `*.jpg`). The mockups win where text and mockup differ.

## Global Constraints

- Colours only from tokens: `--bg`, `--tile` (8 px band, avatars), `--fg`, `--fg-muted`, `--hair`, `--indigo` (accent fill), `--ink-yours-text` / Tailwind `text-yours` (accent as text), `--yours-tint` (your row; already opaque), `--ink-vermilion-text` (drop line). Dark mode is `:root[data-theme="dark"]`.
- Accent only on: active tab underline, your row (rank, name, avatar fill), progress bar, primary pill, up-zone line. Never on headings.
- Chivo weights 400/500/600 only (`font-semibold` max). Sizes: heading 22, stat number 22, row names 15, meta 13–14, label 13.
- 16 px side margins (`px-4`). Rows 56–64 px with hairline dividers. Round avatars 36 px.
- Primary button is `.vekt-cta` (indigo pill, already in tokens.css). No cut corners (`tagClip`), no `MaterialCard`, no medal tiles, no outlined tags, no uppercase eyebrows.
- No hold-colour dot on rows (owner undecided).
- Do not edit: `apps/web/src/log/*`, `design/TabBar.tsx`, Crew/Settings screens, `screens/Profile.tsx`, `main.tsx`, `apps/worker/src/auth.ts`, `styles/tokens.css`.
- Keep `DivisionCard.tsx`, `divisionMaterial.ts`, `reachToNext`, `reachLine` (Profile imports them).
- Keep `PersonMenu` ("More for {name}") on other climbers' rows (person-menu.spec safety contract).
- Keep hooks: `data-board`, `data-row`, `data-rank`, `data-me-row`, `data-zone="up|down"`, `data-zone-of`, `data-going`, `data-outcome`, `data-offline`, `data-countdown`, `data-week-result`, `data-week-move`, `data-week-slabs`, `data-week-held`, `data-week-bounties`, `data-podium`, `data-week-paid`, `data-plane`/Planes hooks.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions (Claude's call)

- **Header:** `DivisionCrest` 44 px as a button (`data-divisions-open`, `aria-haspopup="dialog"`, `aria-label="All divisions"`), h2 `"{Name} League"`, meta `"{gymInfo(slug).name} · ends {Weekday}"` (weekday of `endsAt - 1`, local, long). Under 6 h left: `"· ends tonight"`.
- **Stats** come from the focused floor's *this-week* board, whatever tab is open. Your rank / This week / Days left when you have a row on that board; otherwise Climbers (`rows.length`) / Days left. Days left: `floor(left/24h)` when ≥ 24 h; under 24 h label "Hours left", value `ceil(h)`; under 6 h label "Ends", value "Tonight". `data-countdown` sits on the days-left value. Rank is ordinal (`6th`).
- **Goal line** only when signed in and you have a row on the focused board; other floors show the rule line (`kind: 'rule'`) with no bar; signed out shows the join block instead.
- **Sheet rows** are buttons: tap picks that floor and closes. Yours shows "Your division" in accent text; others show "N climbers" from this-week `tierCounts` (omit the meta if absent). The viewed floor has `aria-current="true"` and a check icon.
- **Phones** have no `Planes`. **Desktop** (`useWide`, ≥ 64rem) keeps `Planes` beside the board as now.
- **WeekResult:** `--bg` page, crest 96 (no plate, rays, shards, sheen, count-up), title 22 semibold fg, `from → to` line, two label-over-number stats, paid rows, full-width `.vekt-cta` Continue. Haptic on up stays.

## Review Focus

1. Viewing another floor (via sheet or desktop slab) while signed in: no rank/goal/you-row stats; climbers + days left + rule line. → Task 2 unit test + Task 5 e2e.
2. Fewer than 2 rows / alone on the floor: no zone lines, no bar crash, goal falls back to rule. → Task 1 tests.
3. Last week tab: header stats still this week; rows show Up/Stayed/Down muted; no zone lines needed beyond existing. → Task 5 e2e.
4. Pinned row on desktop: sticky inside the board column scroller, opaque tint. → Task 5 e2e at desktop.
5. Narrow phone (320 px): header meta and goal aside truncate, no horizontal scroll. → Task 5 e2e.

---

### Task 1: `goalLine()` in model.ts

**Files:** Modify `apps/web/src/stack/model.ts`; Test `apps/web/src/stack/model.test.ts`

**Interfaces — Produces:**
```ts
export type Goal = { lead: string; aside: string | null; bar: number | null };
export function goalLine(r: Reach, up: number, mineXp: number): Goal;
export function ordinal(n: number): string; // 1st 2nd 3rd 4th 11th 12th 13th 21st 22nd
```

- [ ] **Step 1: failing tests** in `model.test.ts`, `describe('goalLine')`:
  - `goalLine({kind:'xp',next:'Silver',xp:40}, 5, 50)` → `{ lead: '40 XP to Silver', aside: 'Top 5 move up', bar: 50/90 }` (bar = mine / (mine + xp)).
  - `goalLine({kind:'xp',next:'Silver',xp:1}, 5, 0)` → bar `0`.
  - `goalLine({kind:'in',next:'Silver',up:5}, 5, 120)` → `{ lead: 'In the top 5 · hold it to reach Silver', aside: null, bar: 1 }`.
  - `goalLine({kind:'rule',next:'Silver',up:5}, 5, 0)` → `{ lead: 'Top 5 move up to Silver', aside: null, bar: null }`.
  - `goalLine({kind:'rule',next:'Silver',up:0}, 0, 0)` → lead `'Silver is next'`, bar null.
  - `goalLine({kind:'top'}, 0, 0)` → `{ lead: 'Top division', aside: null, bar: null }`.
  - `ordinal`: 1→'1st', 2→'2nd', 3→'3rd', 4→'4th', 11→'11th', 12→'12th', 13→'13th', 21→'21st', 102→'102nd'.
- [ ] **Step 2:** `npx vitest run apps/web/src/stack/model.test.ts` → FAIL (not exported).
- [ ] **Step 3:** implement both in `model.ts`; leave `reachToNext`/`reachLine` untouched.
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5:** commit `feat(web): goal line and ordinal for Divisions`.

### Task 2: Board rebuilt to the pass

**Files:** Rewrite `apps/web/src/stack/Board.tsx`. Test: `apps/web/src/stack/board.test.ts` only for any extracted pure helper (e.g. `endsLine(endsAt, now)`, `daysLeftStat(left)`); the rendering is covered by Task 5 e2e.

**Interfaces — Consumes:** `goalLine`, `ordinal`, `reachToNext`, `zoneOf` (model.ts); `DivisionCrest`; `PersonMenu`; `useNameFor`; `gymInfo` + `useGym().slug`; `countdown` not needed.
**Produces:**
```ts
type Props = {
  board: LeagueBoard;            // chosen week, rows for the list
  current: LeagueBoard;          // focused floor, this week: header, stats, goal
  week: 'this' | 'last'; onWeek: (w: 'this' | 'last') => void;
  meId: string | null; signedOut: boolean; offlineSince: number | null;
  onDivisions: () => void;       // crest tap
};
export function Board(p: Props): JSX.Element;
export function endsLine(endsAt: number, now: number): string;        // 'ends Thursday' | 'ends tonight'
export function daysLeftStat(msLeft: number): { label: string; value: string }; // {Days left,'3'} | {Hours left,'5'} | {Ends,'Tonight'}
```

Layout top to bottom (classes indicative, match mockup CSS):
1. Header `flex gap-3 items-center px-4 pt-3.5 pb-1`: crest button (44 px, ≥44 px hit), `h2` 22 semibold `"{name} League"`, `p` 14 muted `"{gym} · {endsLine}"`.
2. Stats `grid grid-cols-3 px-4 pt-4 pb-1.5`: each `<div>` with `<span class="block text-[13px] text-fg-muted">label</span><span class="text-[22px] font-semibold tabular-nums">value</span>`. Signed in with a row on `current`: Your rank (`ordinal`), This week (`"{veks} XP"`), days-left stat. Else: Climbers, days-left stat.
3. Goal (signed in, own row on `current`) `px-4 pt-2.5 pb-4.5` `data-goal`: flex justify-between 14 px, lead semibold, aside muted; if `bar != null` a 4 px track `bg-hair rounded-sm` with fill `data-goal-bar` width `bar*100%`, fill colour `--indigo` light, `--ink-yours-text` dark (use `bg-indigo` plus a `[data-theme=dark]_&` / `dark:` variant, whichever the codebase uses — grep). Not signed in: join block `data-join`: `<p class="text-[14px] text-fg-muted mb-3.5">Every send scores XP. Climb this week to join the {name} League.</p>` + `<Link to="/onboarding" class="vekt-cta w-full">Sign in to join</Link>`. Signed in but no row on `current`: rule-only goal (lead only, no bar).
4. `<div aria-hidden class="h-2 bg-tile" />` band.
5. Tabs `role="tablist"` `aria-label="Week"`, two `role="tab"` buttons `aria-selected`, flex-1, 15 px; selected `text-fg font-semibold border-b-2 border-indigo`, else `text-fg-muted font-medium border-transparent`; container `border-b border-hair`.
6. `data-offline` line (keep copy). Empty/alone copy lines (keep existing strings: "Just you on {name} this week", "Log a climb to get on the board", "Nobody … yet this week"/"Nobody played … last week"), 15 px muted, `px-4`.
7. `h3` 15 semibold `px-4 pt-4 pb-1.5`: `"{n} climbers"` / `"1 climber"` (hide when 0).
8. `<ol>` rows `grid grid-cols-[28px_36px_1fr_auto] gap-3 items-center px-4 py-2.5`, hairline between rows. Rank muted centred; avatar 36 round `bg-tile text-fg-muted text-[13px] font-semibold` initials (first letters of first two words, else first letter; uppercase); name 15 semibold truncate + `PersonMenu` for others (keep `-my-2.5` overhang so row height holds); meta 13 muted `"V5 · 14 sends"` or `"5 sends"` when `grade.consistent == null`; XP 15 semibold. Last week: under XP `data-outcome` 13 muted `Up|Stayed|Down`. Your row: `bg-[var(--yours-tint)]`, rank + name `text-yours`, avatar `bg-indigo text-white`, `sticky top-0 bottom-0 z-10`, no "(you)" suffix. Keep `data-row`, `data-rank`, `data-me-row`, `data-zone-of`, `data-going`.
9. Zone lines (this week, n > 1): after rank `up` (if `up>0 && next && up<n`) `<li data-zone="up" class="px-4 py-2 text-[13px] font-medium text-yours border-t border-hair">Top {up} move up to {next}</li>`; before rank `n-down+1` (if `down>0 && below`) `data-zone="down"` same style in `--ink-vermilion-text`: `Bottom {down} drop to {below}`.
10. Footer `p` 13 muted `px-4 py-3.5 border-t border-hair`: `Ties go to whoever got there first.` (when n > 1).

- [ ] **Step 1:** failing unit tests for `endsLine` and `daysLeftStat` (e.g. `daysLeftStat(3.2*DAY)` → `{label:'Days left',value:'3'}`, `(20*H)` → `{label:'Hours left',value:'20'}`, `(3*H)` → `{label:'Ends',value:'Tonight'}`; `endsLine(endsAt, endsAt-3*H)` → `'ends tonight'`; `endsLine` of a Friday 00:00 local endsAt 3 days out → `'ends Thursday'`).
- [ ] **Step 2:** run → FAIL. **Step 3:** rewrite Board.tsx (remove `MaterialCard`, `materialOf`, `tagClip`, `XpBar`, `Grade`, medals, `shortRule`, `data-pass`). **Step 4:** vitest + `npm run typecheck` (root) PASS (Stack.tsx will be fixed in Task 3; do Tasks 2–3 typecheck together if needed). **Step 5:** commit `feat(web): Divisions board in the Strava pass`.

### Task 3: Divisions sheet and Stack wiring

**Files:** Rename `apps/web/src/stack/LadderSheet.tsx` → `DivisionsSheet.tsx` (git mv, then rewrite body); modify `apps/web/src/screens/Stack.tsx`.

**Produces:**
```ts
export function DivisionsSheet(p: { floors: string[]; focus: number; mine: number | null; counts?: number[]; onPick: (f: number) => void; onClose: () => void }): JSX.Element;
```
- Keep LadderSheet's dialog mechanics (scrim, slide, focus to Close, Tab wrap, Escape, focus back to opener — fallback selector becomes `[data-divisions-open]`). Drop the `ready`/children deferral. Sheet `bg-bg rounded-t-2xl`, `max-w-[480px] mx-auto` on wide screens; grab handle `bg-hair rounded-full`; header "All divisions" 17 semibold; `role="dialog" aria-label="All divisions" data-divisions-sheet`.
- Nine rows, top floor first? **No: Bronze first, matching the ladder order of the old chips (0 → 8).** Each `<button data-division-row={i}>`: crest 28, name 15 semibold, meta 13 (`Your division` in `text-yours` for `mine`, else `{n} climbers`/`1 climber` from `counts[i]`), check icon (Remix `check-line` via `Icon` if present, else none) on `focus` with `aria-current="true"`. Row height ≥ 56, hairlines.
- Stack.tsx: delete `FloorPicker`, `ChipRow`, `materialOf/tagClip` imports, ladder state. Add `const current = useLeague(picked, 'this').data` (same cache key as `data` when week is this). Board gets `current={current ?? data}` and `onDivisions={open}`. Sheet state `divisions` (no `wide` gating; sheet on all widths) with `onPick={(f)=>{setPicked(f); setDivisions(false)}}`, `counts={current?.tierCounts}`. Desktop `<figure>` with `Planes` unchanged; phones render no `figure`. `inert` on the page while the sheet is open. Board column keeps `lg:border-r lg:border-hair` and drop its `px-4 pt-4` padding (Board does its own margins); desktop column padding `lg:px-4 lg:pt-4`.
- [ ] Steps: implement; `npm run typecheck` PASS; `npm test -w apps/web` PASS; commit `feat(web): all-divisions sheet behind the header crest`.

### Task 4: WeekResult in the pass

**Files:** Modify `apps/web/src/stack/WeekResult.tsx`.
- Keep: `weekResultTitle`, dialog role/aria, `data-week-result`, focus on Continue, haptic on up, `land()` fade-ins, `podiumLines` rows with icons, `data-week-move`, `data-week-held`, `data-week-bounties`, `data-podium`, `data-week-paid`.
- Remove: rays, shards, plate, `crestClip`, `materialOf`, `tagClip`, `GOLD`, `CountUp`, `readableOnDark`, `useDomTheme`, tagline pill.
- New: page `bg-bg`; crest 96 (72 when `innerHeight < 640`) plain; title `h2` 22 semibold `text-fg`; move line 14 muted with `to` in `text-yours` (up) / `--ink-vermilion-text` (down); `data-week-slabs` = two-column label-over-number stats: `Rank` / `{rank}` and `This week` / `{veks} XP` (keep `{' '}` between label and number so text reads "Rank 2"; the number span's text is exactly "340 XP"); paid rows 15 px, pay in `font-semibold` fg; Continue `<button class="vekt-cta w-full max-w-[420px] mx-auto">`.
- [ ] Steps: implement; typecheck; commit `feat(web): plain week result`.

### Task 5: e2e sweep

**Files:** `apps/web/e2e/stack.spec.ts`, `division-ranks.spec.ts`, `stack-perf.spec.ts`, `stack-shots.spec.ts`, `icon-audit.spec.ts`, `identity-shots.spec.ts` (and anything else `grep -rn "/stack" apps/web/e2e` shows failing).
- Headings become `"{Name} League"`. `[data-rule]`/`[data-rule-short]` → assert `[data-zone="up"]` text `Top 4 move up to Platinum` and goal/rule text. `[data-countdown]` → `'3'`. Remove `[data-pass]`, `Hardest V7`, `New`, `[data-xp-bar]`, `[data-medal]` assertions; add `[data-row="p1"]` contains `V6 · ` and footer text.
- Floor picking: `[data-floor-pick]` → open `[data-divisions-open]` then click `[data-division-row="N"]`. `ladder(page)` helper: Planes tests become `test.skip(narrow(page), 'stack is desktop only')`; assert phones have `figure` count 0.
- New tests: (a) sheet lists 9 rows, yours says "Your division", counts from `tierCounts`, Escape closes and focus returns to the crest; (b) signed out: `[data-join]` text + link `Sign in to join` → `/onboarding`, stats `Climbers`; (c) goal `xp` shows bar with width ratio, `in` full bar, `rule` and `top` no `[data-goal-bar]`; (d) viewing another floor signed in shows Climbers stat and no `[data-goal-bar]`; (e) last week rows muted `Up/Stayed/Down`; (f) pinned row in viewport at mobile and desktop with 30 rows; (g) 320 px: no horizontal scroll.
- WeekResult tests: `[data-week-rays]` count 0 for up too; keep the rest.
- [ ] Run `npx playwright test apps/web/e2e/stack.spec.ts apps/web/e2e/person-menu.spec.ts apps/web/e2e/division-ranks.spec.ts` then the full `npm run e2e` (or repo equivalent); restore `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`. Commit `test(web): Divisions e2e for the Strava pass`.

### Task 6 (controller): local check, docs, PR

- Local worker on its own port with `--persist-to` a copy of a seeded D1, preview login, seed: Bronze group of 8 incl. you this week, a Silver group of ≥ 8 with drop zone, and a last-week `league_members` row with `result` and `seen_at NULL` for the WeekResult. Web dev pointed at it via `API_PROXY`. Signed-out check proxied read-only to production.
- Click through at 390 and desktop, light and dark; screenshots via SendUserFile.
- `docs/STATUS.md` row; push; PR.
