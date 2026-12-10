# Design pass, overnight log (2026-12-10)

Branch `claude/design-pass-636b32`, local only, not pushed. Rules from the parent session: build the foundation without waiting for a yes, owner vetoes in the morning. Plan a day / auto pool and the climber filters / climb page are left until last.

## Calls made
- Went ahead on the foundation mockups without the owner's yes (parent session's instruction, owner asleep). Mockups in `docs/design/foundation-mockups/`, screenshots copied to `docs/audits/design-pass/`.

## Check in the morning
- **Geo with routes: Geo 20 is flagged `kind='rope'` in the seeded setter data** (Zone 20). Staging and my local copy list it under "Walls (Routes)". Not fixed, not a design file. Reset it in the staging DB or re-seed. Details in the audit.
- Light mode now uses a grey page (#F3F3F6) with white raised cards; the Strava-pass white page is gone. Veto point.
- Feed tab icon is still the house icon (remixIcons.tsx is also edited on the kaya branch).
- Sheet/drawer exits and back-direction page slide: sheet exit done for the setter Sheet only; climber sheets not yet.
- TabBar.tsx will conflict with claude/kaya-climber-map-532c02; resolve by keeping its tabs filtering and my PILL/TAB classes.
- 22 files on the kaya / setter-auto-pool branches were left out of the font-size codemod.
- Setter climb cards: status pill is now green when Complete, grey otherwise (indigo reserved for primary action).
- **Antigravity (`agy`) review did not run.** Auto mode denied it (it sends the diff and screenshots to an external Google service, asked for by another session, not the owner). Not retried. If you want it, approve it in this session. The chunk-1 diff is saved at /private/tmp/claude-501/s/922723104230/scratchpad/chunk1.diff.
- Fable branch review: fixed Sheet stuck after a declined close, timer cleanup, page-in key now the resolved path, setter shell no longer re-animates its own nav, Map no longer marked current on other setter tabs, tab pill visible on the raised bar, sidebar highlight visible, light done-green darkened to pass AA. **Not fixed:** in light mode overlay equals raised (both white), so hover fills on rows inside sheets and the drawer are invisible. Pick a hover colour for sheets. Setter screens have no page slide-in (kept off to stop the nav blinking).
- **Ruling (from the coordinating session, owner asleep):** in light mode, hovered/pressed/current rows inside sheets and the drawer use the page grey (`--bg`, #F3F3F6). No new colour. Dark unchanged.
- Re-checked at 390 px (local, light mode): active pill and single current tab (Assignment), drawer hover grey, scrim close plays exit and sheet unmounts, scrim+Escape together closes once, Complete green and the grey "Not set" pill. **Not exercised in a browser:** the declined-close (dirty Finish-climb) case; fixed in code only. Shots 9-11 in docs/audits/design-pass/.
- **Queue state:** foundation, setter shell/cards and climber tab bar are done and checked. Climber Profile (Strava-style bands separated by the raised colour) reads fine on the new tokens at 390 px dark, no markup change needed. Profile.tsx, Stack.tsx and ~77 other files are on the kaya / setter-auto-pool branches, so their font-size move and any restyle should happen after those merge. Remaining after that: Feed tab icon, climber sheet exit animations, confirm/save motion helper, shared button/chip/row components, Plan a day, climber filters and climb page.
