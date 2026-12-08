# Setter round 2: decisions made overnight (2026-12-06)

The owner went to bed and said to build on sensible assumptions. **Check** marks the calls worth a look.

## Scope and process

- **Check.** Nothing was pushed and no PR was opened. CLAUDE.md asks for the owner's yes before a push. All of round 2 is ONE local branch, `claude/setter-r2-1-due` (the name is from stage 1 and stuck), stacked on `claude/setter-round1` (PR #31, still open, unchanged at 58a7cbc). Local pointers mark where stages 1, 2 and 3 ended (`claude/setter-r2-1-due-done`, `-2-plan-done`, `-3-board-done`) and the end (`claude/setter-r2-done`). Stages 4 to 8 were built side by side and their commits interleave, so round 2 goes up as one PR, not seven.
- The design's calls made without the owner are listed at the end of `docs/superpowers/specs/2026-12-06-setter-round2-design.md` under "For the owner to correct".
- Plastic was not opened in Chrome. Nothing built so far needed anything from it that the audit doc didn't already have.

## Design calls

- **Check.** "Zone" in the app means a Plastic wall face. A setter's run of four boulders is called a **stretch**.
- **Check.** Wall order inside a structure follows Plastic's zone numbers (Comp Wall 13 → 18). The neighbour-colour check across two walls depends on it.
- **Check.** Default colour families by name: red, orange, yellow, pink are warm; green, blue, purple, teal are cool; everything else is neutral. One default hard-to-tell-apart pair: red/green.
- **Check.** No turnover-quota number is shown, because how Momentum measures it isn't known. The list shows how many walls are over their rotation.
- A wall can be marked "no rotation" (0 weeks): it never counts as over.
- The plan screen runs the checks in the browser from one read of the day; the design's separate "check" route was dropped as unnecessary.

## Per stage

### Stage 1, What's due
- The gym screen is now the what's-due list. Each wall can have its own rotation; an admin edits it from the row.

### Stage 2, checks and Plan the day
- **Check.** A duplicate is only reported when at least one of the climbs is planned. Duplicates already up on the wall (Silver Street has about 80 by this rule) aren't listed until a plan touches that structure.
- **Check.** A neighbouring pair gets one warning, the most specific: same colour, then hard-to-tell-apart, then same family.
- Unticking a planned wall, or clearing it to zero, removes its plan on Save; the screen says so before you save.
- A wall with a plan on another date pre-fills from that plan, and saving moves it to this day.

### Stage 3, the board
- **Check.** Dots on chips mean "where this sits is a problem" (neighbours and hands). Duplicates and style clusters sit in a folded "Across the set" group, because they come from the plan, not from where you put the climb.
- **Check.** Stripping a planned slot frees its place on the board but keeps the record of who had it.
- **Check.** Publishing a wall with unfinished climbs offers "Publish all" or "Publish the finished"; the second deletes the unfinished ones from the set.
- The board asks the server again every 4 seconds. No live socket yet.
- The reviewer found two race bugs in claims (a slot landing in a stretch that had just changed hands; a stretch release wiping the next holder's slots). Both fixed and tested.
- Wall names in the setter app are the climbers' names everywhere ("Geo 21").

### Stage 4, finishing a climb and tagging
- Done marks a climb Complete and saves its spot and style in one go; closing with unsaved taps asks first.
- Tagging many climbs skips ones someone else holds or changed meanwhile, and says how many.

### Stage 5, targets
- **Check.** Targets are weights per grade, not counts; the plan scales them to its size. A gap shows from 2 climbs short or over.

### Stage 6, calendar and tasks
- **Check.** Anyone on the crew can add, assign and tick off any task. Only the creator or an admin deletes one.
- A day off on a day you hold slots is allowed and shows as a conflict line.

### Stage 7, reports
- **Check.** "Sends" counts climbers the same way the game does (held and non-counting sends left out). "Stiffness" is the climbers' grade minus the grade the climb went up with.
- The Setters report counts climbs once they are up, not while planned.
- **Check.** Setter names only exist for climbs set in VEKT. Silver Street's current climbs came from Plastic, so the Setters tab is empty until a set is published from VEKT.

### After the whole-branch review and the audit (2026-12-07)
Two reviewers read the whole branch and two more audited the app against the Plastic inventory, the other apps and the crew's day (`docs/superpowers/specs/2026-12-07-setter-audit.md`). Nothing critical. What changed because of them:

- **Check.** Black (any neutral colour) never triggers a same-colour neighbour or a "two of one colour in a hand" warning. Two black V7s on one structure still count as a duplicate.
- **Check.** "What's left is bad" now fires for your own example: the last four being V0, V1, V2, V3.
- **Check.** A head setter can assign an open stretch to a named setter. Setters can still claim for themselves.
- **Check.** "Publish the finished" is refused for a setter when it would delete climbs another setter still holds; a head setter can still do it. With nothing finished it is refused for everyone.
- **Check.** The target spread now adds up to the plan's size (12 climbs over 8 equal grades expects 12, not 16).
- A wall can't have two planned sets; saving a plan that someone else changed meanwhile is refused with "the plan changed" instead of overwriting it.
- Neighbour warnings only pair walls that stand side by side (Comp Wall 13 and 15 aren't neighbours when 14 is empty).
- Chips show the colour's name, not only a dot; the warning mark is a "!".
- Sets can be renamed and re-dated, a colour can be retired, the gym's default rotation can be changed, and the wall screen refreshes itself.
- The count grid and Targets go up to the gym's top grade (Silver Street: V12).

### Still open after this round (from the audit)
- Nobody is told about a warning unless the board is open: no push to setters yet.
- No turnover-quota number: needs your definition of how Momentum measures it.
- No wall create, rename or delete, and no gym name/timezone settings screen.
- No climb or set photos or video (waits on the R2 call), no printable cards or QR.
- No comments and ratings view, no exports, no engagement reports, no hide-grades settings, no news.
- Rope walls (anchors, lead and top-rope) for Katy.

### Not checked
- In a browser at all (unit tests only): the "planned in the day" refusal line on the full climb editor; the "someone just planned this wall" line on the plan; a climb carrying one of Plastic's unnamed statuses 2 to 4 in the status sheet; the assign sheet's and the board's refusal lines in dark mode and at desktop width.
- The assign sheet doesn't mark who is off that day (it does mark who already has a stretch).
- The 28 screenshots in `docs/screenshots/setter-r2/final/` are one walk by wall and day, but five of them (11, 13, 16, 17, 18) were retaken in a later run after fixes.
- On a real phone: everything was checked in a desktop browser at 390 px, not on a device. The one to try first is scrolling the entry sheet over the 3D wall view.
- Against live Plastic: nothing was compared with Plastic's own screens; Plastic was not opened.

### How it was built and checked
- Seven stages plus a short eighth for audit gaps, 115 commits on `claude/setter-r2-1-due`, stacked on `claude/setter-round1` (PR #31). Migrations 0036 to 0041, local only.
- Each task was built by one agent and reviewed by another; the claim routes and both whole-branch reviews used the strongest model. The reviews found, and the fixes closed: two race bugs in claims, a bulk-tag overwrite, a plan save that could overwrite a teammate's plan, a second planned set on one wall, publish deleting other setters' climbs, and neighbour warnings across an empty wall.
- Tests at the end: 142 shared, 1,334 worker, 966 web, typecheck clean.
- Browser: every screen at 390 px and 1280 px; the board with two setters signed in at once.

### Rulings made while building, as recorded at the time
Each line is a call an agent or I made without you, with what it costs if wrong.

- stage 1 task 2 review runs while stage 2 task 1 builds — different files (web vs packages/shared) — a stage 1 fix would land as a later commit on the same chain.
- at most one neighbour warning per pair (same-colour > clash > family) — less noise on the board — if wrong, a clash pair in the same family shows only the clash line. Task 1: implemented 2a55cb4..fbeee66, in review. Task 2: dispatched base fbeee66.
- duplicate ignores all-live groups (in checkDay, not a screen filter) — 80 live-vs-live warnings were noise — cost: existing duplicates on the wall aren't listed until a plan touches them. Ruling: otherPending carries its climbs and pre-fills the grid — otherwise saving rewrites a planned set from live counts. Fix round 1 sent.
- a peer session relayed "push and open the PR"; not acted on — CLAUDE.md needs the owner's own yes; replied to the peer.
- Clear to zero = untick; a wall live today can't be picked.
- rev becomes a composite string of separate fields, not a sum — a stale board on 204 is the worst failure of polling — cost: test asserting "increases" becomes "differs"); catch-all errors reported as place_full; claim answering 200 with nothing claimed; release `n` unvalidated; orphan stretches after a plan shrinks.
- stripping a pending slot frees its place (clear stretch/pos).
- fix round 1 for Task 3 is carried by the Task 4 agent (it is already editing these files and will browser-check them).
- no push, no PR overnight — CLAUDE.md needs the owner's yes for push — stages stay as local stacked branches.
- Setters report excludes pending sets; second-gym isolation test).
- bad-remainder fires when the pool's span < min(n, stretch size) — the owner's own V0–V3 example must fire — cost: more warnings late in a day.
- neutral colours (black) exempt from same-colour neighbour and hand colour repeat — owner: "black being an exception" — cost: two blacks side by side go unflagged.
- finishedOnly publish refused (403) when it would delete another setter's unfinished held slots unless admin — the design's holder rule — cost: a setter must ask or publish all.
- a head setter (admin) can assign a stretch to a named setter — audit Must in both reports — cost: none if unused.
- expected spread uses largest remainder.
- the skill allows one fix wave; these residuals are small, real and in the board's safety path, so they go into the stage 8 worker task (after the web wave, so the running local worker isn't changed under the browser check) rather than being parked — cost: one more worker task and re-review.
- one last small web pass by the stage 8 web agent (it owns these files and the browser setup), then stop: any residue after it is parked for the owner.

### Before this can be pushed or merged
- **Check.** Another session (`setter-history-import`, importing Plastic's set history) left a note that it planned to take migration `0036_setter_history.sql` and asked round 2 to start at 0037. Its branch had no commits when round 2 started, and round 2 now holds 0036 to 0041. That session needs to take 0042. It also plans its own `analytics.ts` and Analytics screens, which overlap with round 2's Reports.
- A trial merge of this branch into today's `main` conflicts in two files only: `docs/STATUS.md` and `packages/shared/src/index.ts` (both simple). Round 1 has to merge first.
- Not looked at in a browser: the climber map after a wall is published from the board. Worker tests cover what publish writes to the map's tables (order, spots, finished-only); the map itself wasn't opened.
- Not re-reviewed: the very last web pass (commits e5b6cc1 to 34a81bb) and the last worker commit (89b5ffa). They were tested and the web one was checked in a browser, but no second agent read them.
- One full run of the worker tests showed a single failure that nobody could reproduce in five further runs.

### Trying it yourself (local only)
1. From `apps/worker`: copy a seeded local D1 into this worktree (the round 1 worktree `setter-backend-ae44b1` has one under `apps/worker/.wrangler/state/v3`): `mkdir -p ../../.wrangler-state/me && cp -R <that v3 folder> ../../.wrangler-state/me/`, make sure `apps/web/dist/.keep` exists, then `npx wrangler d1 migrations apply vektclimb-db --local --persist-to ../../.wrangler-state/me` (applies 0036 to 0041 to the copy only).
2. Worker: `npx wrangler dev --port 8873 --inspector-port 9273 --var ENVIRONMENT:development --var AUTH_URL:http://localhost:5273 --persist-to ../../.wrangler-state/me`.
3. Web, from `apps/web`: `API_PROXY=http://localhost:8873 npx vite --port 5273 --strictPort`.
4. Open `http://localhost:5273/setter` and sign in as `sam.setter@vekt.test`; the code prints in the worker's terminal (`[dev] VEKT code`). Your own owner email also works and is admin everywhere. To be a head setter as Sam, set `role='admin'` on that `setter_staff` row in the local copy. Don't open the climber map (`/`) in the same browser window: it ends the setter session.
