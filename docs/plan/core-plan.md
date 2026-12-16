# The core plan: one finished, consistent VEKT

Owner, 2026-12-15:
- "it needs to replace Plastic, Kaya, Stōkt... done well."
- Later the same day: "if it's already built out, we don't have to delete it... some pieces just aren't fully complete... I don't want to present like a mismatched kind of thing that is like half done, half created... these are all things that I want to have exist."
- They also want "a more structured, built out way" to review and iterate, "what principal engineers are doing", and to send setters a link to try it.

This page is the one plan. Where it and an older plan disagree, this page wins. The detailed setter build list stays in `docs/plan/screen-inventory.md` (Build list, area 1). The setting day design is in `docs/superpowers/specs/2026-12-15-setter-day-flow-design.md`.

## 1. What VEKT has to be

**The three replacements are the floor:**

| Replaces | VEKT's part | Done means |
|---|---|---|
| Plastic (setters) | The setter link: the day on the map, finish and publish, the gym (walls, climbs, grades, tags), and the head setter's plan, numbers and set-up. | The crew runs a real Silver Street reset in VEKT (build list step 9), and it is no slower than Plastic. |
| Kaya (climbers, gym features only) | The map, the climb page, logging (send, flash, try, and the hold-to-log petal), grade votes, stars, comments, profile and logbook, projects, lists, CSV import and export, the grade pyramid, and new-set alerts. | A climber can do everything they use Kaya for at the gym, signed in, on an iPhone. |
| Stōkt (spray walls) | Spray walls with holds, problems, logging, resets, and setting up a spray wall on the staff side. | A spray wall is set up from photos and climbed on, on a phone. |

**Built and kept, because each one is a reason for Momentum to say yes.** These get finished to the same standard as the replacements; they are not cut.

| Kept | What it means for the business |
|---|---|
| Territory game | Brings climbers back to older sets and spreads them around the gym, instead of everyone crowding the newest wall. |
| Traffic (the heat layer) | Shows which walls and zones people actually climb, which helps decide what to reset next and where the gym is crowded. |
| Spray walls | Replaces Stōkt, which costs hundreds per wall, with something built in-house. |
| Climber DNA helix | A profile climbers want to come back to. It gets restyled to the glass look (section 3). |
| Grade path, projects, weekly goal and streak | They give climbers a reason to log every session, and that logging is the data the setters and Traffic run on. |

**Paused until Momentum says yes** (code kept, switched off or hidden): divisions and crews, and the feed with fist bumps. Pausing them is one small change that goes live with your yes.

**"Finished" means the same five checks for everything on this page:**
1. It works signed in on a real iPhone and in a desktop browser.
2. It has loading, empty and error states, and nothing gets stuck.
3. There's an end-to-end test for it.
4. There are no console errors.
5. It matches the core look (section 3).

## 2. The order

**Week 0: set up how we work (section 4), then clear the decks.**
- **Clear the backlog in one batch.** Every branch and question waiting on you goes on one list, each with my pick. Today that's:
  - PRs #131 and #130;
  - `claude/marks-steady`;
  - the setter day design doc;
  - the Plastic add-only script's three questions;
  - the Silver Street "run by VEKT" flag. While it's on, climbs set by hand in Plastic don't reach VEKT.
- Pause divisions, crews and the feed.
- Write the core look (section 3).

**Phase 1: the setter link (Plastic).**
- Build list steps 1 to 8. The setting-day design doc covers step 3.
- While Kaya is still in use, the add-only Plastic script copies a published day into Plastic, with its one off switch and its record of every send (`screen-inventory.md` 1d-2).

**Phase 1.5: first setters try it** (section 5), as soon as steps 1 to 3 and the bug sweep pass.

**Phase 2: one look everywhere.** The consistency pass in section 3, screen by screen.

**Phase 3: the climber app (Kaya), territory, Traffic and the helix.** A signed-in sweep of every flow on a real iPhone, with the fix list worked to zero. TestFlight follows once your Apple Developer account exists.

**Phase 4: spray walls (Stōkt).**
- Finish hold picking: the whole-wall outline, combining photos, and the dim-and-light picking screen.
- Move spray wall set-up to the staff side.

**Phase 5: trial day and pitch.**
- Build list step 9: a real reset in VEKT, timed against a Plastic day.
- The pitch is one page, written in business terms like the table in section 1:
  - what Plastic, Kaya and Stōkt cost (`docs/plan/cost-story.md`);
  - the trial day's times;
  - what the setters said;
  - a short video.

## 3. One look

You don't want to show something half one style and half another. Two parts show the problem today:
- the halftone title screen is a different visual language from the glass app it opens into;
- the DNA helix is its own style.

1. **Write the core look down once** in `DESIGN.md`, as a short "Core look" section, from what you've already liked:
   - dark only;
   - clear glass on controls that tips toward your finger;
   - the calm map with plain grade chips;
   - one indigo main action per screen, with no glow;
   - Bricolage Grotesque;
   - Remix line icons;
   - wall colour only on ticks and icons.

   Every screen is built to it. A screen isn't re-decided on its own.
2. **The parts list is the source of truth.** Buttons, chips, sheets, rows, cards and charts come from one shared set of components (the glass kit in `apps/web/src/design/`). A screen that draws its own button is a bug.
3. **The consistency pass:** a screenshot of every screen, climber and setter, signed in and signed out, at phone width. Each one is marked "matches" or "doesn't", with what's off. Then the "doesn't" list gets fixed one item at a time. The first known items:
   - **Title screen:** rebuilt in glass. Halftone stays only where it carries meaning, which is the Traffic layer.
   - **DNA helix:** restyled to glass, with the same light, rim and motion as the controls.
   - **Charts:** one chart style across the app. The setter's grade curve and the gym numbers get set and needed bars, the same spacing, and labels in the text colour.
4. **A check stops drift.** The screenshot tour runs on every change and is compared with the last approved one, so a screen that changes look without meaning to is caught before you see it.

## 4. How we work (the engineering flow)

This is how a small, senior team ships steadily. Each step exists so that you review less and things stay consistent.

1. **One list of work.** A GitHub Project board (free) holds every task, nothing else. Each card has what, why and "done means", and sits in one column: Next, Building, Review, Done. Chat stops being where work lives; you look at the board.
2. **Write it, then build it.** Anything bigger than a day gets a one-page design first, which you approve once. After that it's built without asking again unless the design turns out wrong. Small fixes skip this.
3. **Small pull requests.** One change each, a few hours of work, so each is easy to check and easy to undo. Every PR description has the same template:
   - what changed;
   - screenshots at phone and desktop size;
   - what was tested;
   - what wasn't.
4. **Automatic checks on every PR (CI).** The repo has none today. GitHub Actions on a private repo has free minutes each month (2,000 on the free plan; to be confirmed for this account before turning it on). Every PR runs:
   - type checks;
   - unit tests;
   - the end-to-end tests;
   - the screenshot tour and its comparison.

   A red check blocks the merge, so nothing broken reaches you.
5. **Review by a second pair of eyes before you.** A separate reviewer session reads every PR against the core look and the code rules. The building session fixes what it finds. You only see work that has passed.
6. **Switches for anything unfinished.** New work lands behind a switch that's off on the live site, so main is always safe to ship and nothing half-done is visible.
7. **A weekly release.** One day a week:
   - you get one demo of what landed: a short tour, plus a link to try it on your phone;
   - you say yes, and it goes live;
   - the release gets a short changelog in plain words, which can be shown to Momentum.

   Outside that day, only blockers reach you.
8. **At most three working sessions:** the main build, fixes that block it, and one spare. Nothing new starts until something merges.
9. **A standing yes for the safe steps** (your call; it changes the hard rules in `CLAUDE.md`):
   - **Allowed without asking:** pushing branches and opening PRs; merging a PR into `main` once CI and the reviewer have passed it; deploying `main` to the staging site.
   - **Still needs your yes:**
     - deploying to vektclimb.com (the weekly release);
     - remote database migrations;
     - anything that writes to Plastic;
     - turning on a paused feature.

## 5. Setters trying it

- **Where:** the practice copy of Silver Street (build list step 2) on the staging site. Setters can tap anything, and nothing touches live climbs, Plastic or Kaya.
- **Getting in:** you invite each setter by email, and they sign in with Google.
- **Feedback** (free, no paid services):
  - There's a "Send feedback" row in the setter menu, and pressing and holding the screen title opens it too.
  - It sends a short note, the screen it came from and the phone model, with a small screenshot stored in the database (R2 stays off).
  - Each note becomes a card on the board.
  - The setter sees "Fixed" next to their note once the change ships.
- **Who first:** two or three setters you trust, then the rest of the crew after one round of fixes.

## 6. Decisions waiting on you

1. The standing yes in section 4, point 9: yes, no, or narrower?
2. Your weekly release day.
3. Is turning on GitHub Actions CI (free minutes) and a GitHub Project board OK?
