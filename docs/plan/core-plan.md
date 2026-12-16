# The core plan: replace Plastic, Kaya and Stōkt, and nothing else yet

Owner, 2026-12-15: "it needs to replace Plastic, Kaya, Stōkt. It needs to be basically finished on those three fronts and done well... things like the helix, the feed, all of these sort of additionals... we just sideline them... once this project gets okayed, then we start developing... the side features." The owner also wants less to review, and wants to send setters a link to try it.

This page is the one plan. Where it and an older plan disagree, this page wins. The detailed setter build list stays in `docs/plan/screen-inventory.md` (Build list, area 1). The setting day design is in `docs/superpowers/specs/2026-12-15-setter-day-flow-design.md`.

## 1. What VEKT has to be

| Replaces | VEKT's part | Done means |
|---|---|---|
| Plastic (setters) | The setter link: the day on the map, finish and publish, the gym (walls, climbs, grades, tags), the head setter's plan, numbers and set-up. | The crew runs a real Silver Street reset in VEKT (build list step 9), and it is no slower than Plastic. |
| Kaya (climbers, gym features only) | The map, the climb page, logging (send, flash, try, and the hold-to-log petal), grade votes, stars, comments, profile and logbook, projects, lists, CSV import and export, the grade pyramid, new-set alerts. | A climber can do everything they use Kaya for at the gym, signed in, on an iPhone. |
| Stōkt (spray walls) | Spray walls with holds, problems, logging, resets, and setting up a spray wall on the staff side. | A spray wall is set up from photos and climbed on, on a phone. |

**"Bulletproof" means the same five checks for every core flow:**
1. It works signed in on a real iPhone and in a desktop browser.
2. It has loading, empty and error states, and nothing gets stuck.
3. There's an end-to-end test for it.
4. There are no console errors.
5. A screenshot tour exists that you can look through in one sitting.

## 2. Paused until Momentum says yes

The code stays. Each feature is switched off or hidden, so turning it back on later is a setting, not a rebuild. My call on the list; you veto anything here.

| Paused | How it's switched off |
|---|---|
| Territory game: races, takes, the crown, today's three goals, XP lines | `GAME_OFF_GYMS="*"` (off at every gym) |
| Climber DNA helix and DNA names on You | hidden on You |
| Feed, session posts and fist bumps | Feed entry hidden; session pages stay as the log of a day |
| Divisions, leagues and crews | already parked on 2026-12-14; stay hidden |
| Weekly goal and streak | hidden on You |
| Map layers: Traffic and Friends tonight | Layers button hidden |
| Accent switch (Momentum orange) | setting hidden; indigo stays |
| Apple Watch and Apple Health | left out of the first App Store build |
| Beta video | already off (needs R2) |

Doing this is one small branch. It goes live with your yes, like any deploy.

## 3. The order

**Week 0 (now): clear the decks.**
- **Clear the backlog in one batch.** Every branch and question waiting on you goes on one page, each with my pick, and you answer in one sitting. Today that's:
  - PRs #131 and #130;
  - `claude/marks-steady`;
  - the setter day design doc;
  - the Plastic add-only script's three questions;
  - the Silver Street "run by VEKT" flag. While it's on, climbs set by hand in Plastic don't reach VEKT.
- **Pause the extras:** the switch-off branch from section 2.
- **Freeze the look.** One section in `DESIGN.md`, "Core look", holds what you've already liked and nothing else:
  - dark only, with clear glass on controls that tips toward your finger;
  - the calm map, with plain grade chips on the wall;
  - one indigo main action per screen, with no glow;
  - Bricolage Grotesque, and Remix line icons.

  After that, screens are built to it and not re-decided one at a time.

**Phase 1: the setter link (Plastic).**
- Build list steps 1 to 8: sign-in, the practice copy, the day on the map, adding someone to the day, finish and publish, the gym, the head setter's screens, and the signed-in bug sweep.
- The setting-day design doc covers step 3.
- While Kaya is still in use, the add-only Plastic script copies a published day into Plastic, with its one off switch and its record of every send (the guard rails in `screen-inventory.md` 1d-2).

**Phase 1.5: first setters try it.** This starts as soon as steps 1 to 3 and the bug sweep pass. Section 5 has the details.

**Phase 2: the climber app (Kaya).** No new features. A signed-in sweep of every core flow in section 1 on a real iPhone, and a fix list worked to zero. TestFlight follows once your Apple Developer account exists.

**Phase 3: spray walls (Stōkt).**
- Finish hold picking: the whole-wall outline, combining photos, and the dim-and-light picking screen.
- Move spray wall set-up to the staff side.

**Phase 4: trial day and pitch.**
- Build list step 9: a real reset in VEKT, timed against a Plastic day.
- The pitch is one page:
  - what Plastic, Kaya and Stōkt cost (`docs/plan/cost-story.md`);
  - the trial day's times;
  - what the setters said;
  - a short video of the day.

## 4. Less for you to review

You're the bottleneck because nearly every change ends with a question or a screenshot for you. Here's how that changes:

1. **One waiting-on-you page.** I keep a single page listing everything that needs you. Each item carries my pick and a yes/no.
   - Reversible craft calls (spacing, wording, which of two layouts) are made, logged on that page as "made", and stay unless you veto. They don't wait.
   - Only calls that are hard to undo, or that change what the product is, wait for you.
2. **Checks happen before anything reaches you.** Every on-screen change first gets:
   - the phone and desktop screenshot tour;
   - a design review against "Core look";
   - a code review;
   - the unit and end-to-end tests.

   The session fixes what those find. You see the tour only after it's clean.
3. **One review a week.** Once a week you get one tour of everything that landed, plus a link to try it on your phone. You answer in one sitting. Outside that day, only blockers reach you.
4. **At most three working sessions at a time:** the setter build, fixes that block it, and one spare. Nothing new starts until something merges.
5. **A standing yes for the low-risk steps** (this one is your call, and it changes `CLAUDE.md`'s hard rules):
   - **Allowed without asking:** pushing branches and opening PRs; merging a PR into `main` once every check in point 2 has passed; deploying `main` to the staging site.
   - **Still needs your yes:**
     - deploying to vektclimb.com, once a week in the weekly review or when you ask;
     - remote database migrations;
     - anything that writes to Plastic;
     - turning a paused feature back on.

   Without this yes, everything keeps waiting on you as it does today.

## 5. Setters trying it

- **Where:** the practice copy of Silver Street (build list step 2) on the staging site. Setters can tap anything, and nothing touches live climbs, Plastic or Kaya.
- **Getting in:** you invite each setter by email, and they sign in with Google.
- **Feedback** (built in phase 1.5, free, no paid services):
  - There's a "Send feedback" row in the setter menu, and pressing and holding the screen title opens it too.
  - It sends a short note, the screen it came from and the phone model. A small screenshot is stored in the database (R2 stays off).
  - I read new feedback every day and fold it into the build list.
  - The setter sees "Fixed" next to their note once the change ships.
- **Who first:** two or three setters you trust, then the rest of the crew after one round of fixes.

## 6. Decisions waiting on you

1. Is the pause list in section 2 right, with anything to add or keep?
2. The standing yes in section 4, point 5: yes, no, or a narrower version?
3. Which day of the week is your review day?
